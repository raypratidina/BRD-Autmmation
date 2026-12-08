import test from "node:test";
import assert from "node:assert/strict";
import {
  budgetRequest,
  estimateInputTokens,
  groqRequestBudget,
  MinuteGate,
} from "../src/lib/request-budget";
import { splitSource, mergeDocuments } from "../src/lib/engine/document-parts";
import { generateDynamicPrototype } from "../src/lib/codegen-generator";
import { POST } from "../src/app/api/parse-brd/route";
import { ASPECTS } from "../src/lib/engine/document-coverage";
import { mobileDocument } from "./fixtures";
const output = () =>
  new Response(
    JSON.stringify({
      choices: [
        {
          finish_reason: "stop",
          message: { content: JSON.stringify(mobileDocument) },
        },
      ],
      usage: { prompt_tokens: 900, completion_tokens: 500 },
    }),
  );
async function mock(
  work: (calls: any[]) => Promise<void>,
  response: (body: any, count: number) => Response,
) {
  const oldFetch = global.fetch;
  const oldKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "budget-test";
  const calls: any[] = [];
  global.fetch = async (_url, options) => {
    const body = JSON.parse(String(options?.body));
    calls.push(body);
    return response(body, calls.length);
  };
  try {
    await work(calls);
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
}
test("source partitioning preserves every character and Unicode", () => {
  const source = Array.from(
    { length: 100 },
    (_, i) => `## Bagian ${i}\nKebutuhan 👩🏽‍💻 nama dan nomor.\n`,
  ).join("");
  const parts = splitSource(source, 500);
  assert.equal(parts.join(""), source);
  assert.ok(parts.every((p) => p.length <= 500 && !/[\uD800-\uDBFF]$/.test(p)));
});
test("merge preserves screen identities, conflicting fields and cross-part actions", () => {
  const a = structuredClone(mobileDocument);
  a.screens = [a.screens[0]];
  a.screens[0].id = "home";
  a.screens[0].components = [
    {
      id: "section-0-0",
      component: "Form",
      title: "Identitas",
      description: "",
      fields: [
        { name: "identity", label: "Identitas", type: "text", required: false },
      ],
      items: [],
      actions: [{ label: "Profil", target_screen_id: "profile" }],
    },
  ];
  const b = structuredClone(a);
  b.screens[0].components[0].fields[0].type = "number";
  const c = structuredClone(a);
  c.screens[0].id = "profile";
  c.screens[0].title = "Profil";
  const merged = mergeDocuments([a, b, c]);
  assert.equal(merged.document.screens.length, 2);
  assert.deepEqual(
    merged.document.screens[0].components[0].fields.map((f) => f.type),
    ["text", "number"],
  );
  assert.equal(
    new Set(merged.document.screens[0].components[0].fields.map((f) => f.name))
      .size,
    2,
  );
  assert.equal(
    merged.document.screens[0].components[0].actions[0].target_screen_id,
    "profile",
  );
  assert.equal(merged.targetMaps[2].get("section-0-0"), "section-1-0");
});
test("preflight counts context and reserves output before fetch", () => {
  const body = {
    model: "openai/gpt-oss-120b",
    max_completion_tokens: 12000,
    messages: [{ content: "schema dan data" }],
    response_format: {
      type: "json_schema",
      json_schema: { schema: { type: "object" } },
    },
  };
  const result = budgetRequest(body, "groq", "generate");
  assert.ok(result.reserved <= groqRequestBudget());
  assert.equal(
    result.reserved,
    estimateInputTokens(body) + Number(result.body.max_completion_tokens),
  );
  assert.ok(Number(result.body.max_completion_tokens) <= 3072);
  assert.throws(
    () =>
      budgetRequest(
        { ...body, messages: [{ content: "X".repeat(30000) }] },
        "groq",
        "generate",
      ),
    /Konteks permintaan terlalu besar/,
  );
});
test("minute gate waits for rolling window and settles actual usage", async () => {
  let now = 0;
  const waits: number[] = [];
  const gate = new MinuteGate(
    100,
    () => now,
    async (ms) => {
      now += ms;
    },
  );
  const settle = await gate.reserve(70);
  settle(20);
  await gate.reserve(70);
  assert.equal(now, 0);
  await gate.reserve(30, (s) => waits.push(s));
  assert.equal(now, 60000);
  assert.deepEqual(waits, [60]);
  await assert.rejects(gate.reserve(101), /anggaran/);
});
test("minute gate countdown waits until enough reservations expire", async () => {
  let now = 0;
  const waits: number[] = [];
  const gate = new MinuteGate(
    100,
    () => now,
    async (ms) => {
      now += ms;
    },
  );
  await gate.reserve(40);
  now = 10000;
  await gate.reserve(50);
  await gate.reserve(80, (seconds) => waits.push(seconds));
  assert.deepEqual(waits, [60]);
  assert.equal(now, 70000);
});
test("413 splits the source adaptively rather than repeating a large request", async () => {
  const source = "Kebutuhan Android dengan formulir. ".repeat(35);
  await mock(
    async (calls) => {
      const result = await generateDynamicPrototype(
        source,
        "adaptive.txt",
        undefined,
        1,
        undefined,
        [],
        "groq",
      );
      assert.equal(result.status, "ok");
      if (result.status === "ok") {
        assert.equal(result.prototype.documentMetrics?.coveragePercent, 100);
        assert.equal(
          result.prototype.documentMetrics?.charsReadByModel,
          source.trim().length,
        );
        assert.equal(
          result.prototype.documentMetrics?.readMode,
          "chunked-generation",
        );
      }
      assert.ok(calls.length >= 3);
      assert.ok(calls.every((c) => c.model === "openai/gpt-oss-120b"));
      assert.ok(
        calls.every(
          (c) =>
            estimateInputTokens(c) + c.max_completion_tokens <=
            groqRequestBudget(),
        ),
      );
    },
    (_body, count) =>
      count === 1
        ? new Response(
            JSON.stringify({
              error: {
                message:
                  "Request too large on tokens per minute: Limit 8000, Requested 9000",
              },
            }),
            { status: 413 },
          )
        : output(),
  );
});
test("large upload audits all source parts within per-request budget and merges valid target IDs", async () => {
  const source =
    Array.from(
      { length: 160 },
      (_, i) =>
        `Kebutuhan Android modul ${i}: tampilkan daftar kegiatan ${i}.\n`,
    ).join("") + "AKHIR_SUMBER";
  const audited: string[] = [];
  await mock(
    async (calls) => {
      const form = new FormData();
      form.append("file", new File([source], "budget-large.txt"));
      form.append("provider", "groq");
      const response = await POST(
        new Request("http://localhost/api/parse-brd", {
          method: "POST",
          headers: { "x-stream-progress": "1" },
          body: form,
        }),
      );
      assert.equal(response.status, 200);
      const events = (await response.text())
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line));
      const data = events.find((event) => event.type === "done");
      const progress = events
        .filter((event) => event.type === "progress")
        .map((event) => event.event);
      const percentages = progress.map((event) => event.percent);
      assert.deepEqual(
        percentages,
        [...percentages].sort((a, b) => a - b),
      );
      for (const phase of ["generation", "audit"]) {
        const work = progress.filter((event) => event.work?.phase === phase);
        assert.ok(work.length > 1);
        assert.equal(work[0].work.completed, 0);
        assert.equal(work.at(-1).work.completed, work.at(-1).work.total);
      }
      assert.ok(events.some((event) => event.type === "preview"));
      assert.ok(
        events.findIndex((event) => event.type === "preview") <
          events.findIndex((event) => event.type === "done"),
      );
      assert.ok(
        events
          .filter((event) => event.type === "preview")
          .every(
            (event) =>
              event.guardrail.passed &&
              event.prototype.projectTitle.includes("sementara"),
          ),
      );
      assert.equal(
        data.prototype.documentMetrics.readMode,
        "chunked-generation",
      );
      assert.equal(data.prototype.documentMetrics.coveragePercent, 100);
      assert.equal(data.prototype.documentValidation.scope, "source_parts");
      assert.equal(data.prototype.documentValidation.status, "passed");
      assert.equal(audited.join(""), source);
      const ids = new Set(
        data.prototype.document.screens.flatMap((s: any) => [
          s.id,
          ...s.components.map((c: any) => c.id),
        ]),
      );
      assert.ok(
        data.prototype.documentValidation.requirements.every((r: any) =>
          r.target_ids.every((id: string) => ids.has(id)),
        ),
      );
      assert.ok(
        calls.every(
          (c) =>
            estimateInputTokens(c) + c.max_completion_tokens <=
            groqRequestBudget(),
        ),
      );
      assert.ok(
        calls.every(
          (c) => !c.messages.some((m: any) => m.content.includes(source)),
        ),
      );
    },
    (body) => {
      if (body.response_format?.json_schema?.name !== "brd_document_coverage")
        return output();
      const { source_text, draft } = JSON.parse(body.messages[1].content);
      audited.push(source_text);
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  assessed_aspects: ASPECTS,
                  requirements: [
                    {
                      id: "r1",
                      aspect: "screens",
                      requirement: "Daftar kegiatan",
                      source_quote: source_text.slice(0, 24),
                      status: "covered",
                      target_ids: [draft.screens[0].id],
                    },
                  ],
                }),
              },
            },
          ],
          usage: { prompt_tokens: 900, completion_tokens: 500 },
        }),
      );
    },
  );
});
test("later quota failure returns an explicitly partial preview with honest source coverage", async () => {
  const source =
    "Kebutuhan Android untuk daftar kegiatan.\n".repeat(150) +
    "AKHIR_BELUM_DIBACA";
  await mock(
    async () => {
      const result = await generateDynamicPrototype(
        source,
        "partial.txt",
        undefined,
        1,
        undefined,
        [],
        "groq",
        "builtin",
        undefined,
        true,
      );
      assert.equal(result.status, "ok");
      if (result.status === "ok") {
        assert.ok(result.prototype.document!.screens.length);
        assert.ok(result.prototype.documentMetrics!.coveragePercent < 100);
        assert.equal(
          result.prototype.documentValidation?.status,
          "audit_incomplete",
        );
        assert.ok(
          result.prototype.documentMetrics!.warnings!.some((w) =>
            w.includes("belum mencakup seluruh dokumen"),
          ),
        );
      }
    },
    (_body, count) =>
      count === 1
        ? output()
        : new Response(
            JSON.stringify({
              error: {
                message:
                  "Rate limit reached on tokens per day: Limit 200000, Used 200000, Requested 1000",
              },
            }),
            { status: 429, headers: { "retry-after": "65" } },
          ),
  );
});
