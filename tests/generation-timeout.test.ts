import test from "node:test";
import assert from "node:assert/strict";
import {
  AiTimeoutError,
  providerDeadline,
  runGeneration,
} from "../src/lib/generation-control";
import { generateDynamicPrototype } from "../src/lib/codegen-generator";
import { POST } from "../src/app/api/parse-brd/route";
import { getTokenUsage } from "../src/lib/token-usage";
import { ASPECTS } from "../src/lib/engine/document-coverage";
import { mobileDocument } from "./fixtures";
import {
  GenerationIdleError,
  GenerationCancelledError,
  requestGeneration,
} from "../src/lib/generation-client";

const timeout = () =>
  new DOMException("The operation was aborted due to timeout", "TimeoutError");
const response = (data: unknown = mobileDocument) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify(data) } }],
      usage: { prompt_tokens: 200, completion_tokens: 100 },
    }),
  );
async function mocked(work: () => Promise<void>, fetcher: typeof fetch) {
  const old = global.fetch;
  const key = process.env.GROQ_API_KEY;
  global.fetch = fetcher;
  process.env.GROQ_API_KEY = "timeout-test";
  try {
    await work();
  } finally {
    global.fetch = old;
    if (key === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = key;
  }
}
test("provider deadline aborts a stalled body and parent cancellation aborts upstream", async () => {
  let aborted = false;
  await assert.rejects(
    providerDeadline(
      async (signal) => {
        signal.addEventListener("abort", () => {
          aborted = true;
        });
        return new Promise(() => {});
      },
      "groq",
      "generate",
      10,
    ),
    AiTimeoutError,
  );
  assert.equal(aborted, true);
  const control = new AbortController();
  let upstream: AbortSignal | undefined;
  const work = runGeneration(control.signal, () =>
    providerDeadline(
      async (signal) => {
        upstream = signal;
        return new Promise(() => {});
      },
      "groq",
      "generate",
    ),
  );
  control.abort(new GenerationCancelledError());
  await assert.rejects(work, GenerationCancelledError);
  assert.equal(upstream?.aborted, true);
});
test("first generation timeout stops after one request and records unknown usage honestly", async () => {
  let calls = 0;
  await mocked(
    async () => {
      await assert.rejects(
        generateDynamicPrototype(
          "Registrasi Android",
          "timeout.txt",
          undefined,
          1,
          undefined,
          [],
          "groq",
        ),
        (error) => {
          assert.ok(error instanceof AiTimeoutError);
          assert.equal(getTokenUsage(error)?.requests, 1);
          assert.equal(getTokenUsage(error)?.unreportedRequests, 1);
          return true;
        },
      );
      assert.equal(calls, 1);
    },
    async () => {
      calls++;
      throw timeout();
    },
  );
});
test("cancelling the API request aborts provider work without fallback", async () => {
  const control = new AbortController();
  let started!: () => void;
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  let calls = 0;
  let signal: AbortSignal | null | undefined;
  await mocked(
    async () => {
      const response = await POST(
        new Request("http://localhost/api/parse-brd", {
          method: "POST",
          signal: control.signal,
          headers: {
            "content-type": "application/json",
            "x-stream-progress": "1",
          },
          body: JSON.stringify({
            text: "Registrasi Android dibatalkan",
            provider: "groq",
          }),
        }),
      );
      await ready;
      control.abort(new GenerationCancelledError());
      const events = (await response.text())
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line));
      assert.equal(events.at(-1).type, "error");
      assert.equal(signal?.aborted, true);
      assert.equal(calls, 1);
    },
    async (_url, init) => {
      calls++;
      signal = init?.signal;
      started();
      return new Promise(() => {});
    },
  );
});
test("JSON and NDJSON return terminal 504 for a provider timeout without model fallback", async () => {
  let calls = 0;
  await mocked(
    async () => {
      for (const stream of [false, true]) {
        const result = await POST(
          new Request("http://localhost/api/parse-brd", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              ...(stream ? { "x-stream-progress": "1" } : {}),
            },
            body: JSON.stringify({
              text: "Registrasi Android",
              provider: "groq",
            }),
          }),
        );
        const data = stream
          ? (await result.text())
              .trim()
              .split("\n")
              .map((s) => JSON.parse(s))
              .find((e) => e.type === "error")
          : await result.json();
        assert.equal(stream ? data.statusCode : result.status, 504);
        assert.match(data.error, /batas waktu/);
        assert.doesNotMatch(data.error, /The operation was aborted/);
      }
      assert.equal(calls, 2);
    },
    async () => {
      calls++;
      throw timeout();
    },
  );
});
for (const stage of ["validate", "repair", "later_part"] as const)
  test(`${stage} timeout preserves the valid draft and sends no extra AI request`, async () => {
    let calls = 0;
    await mocked(
      async () => {
        const text =
          stage === "later_part"
            ? "Registrasi Android dan daftar kegiatan.\n".repeat(90)
            : "Registrasi Android";
        const result = await generateDynamicPrototype(
          text,
          "partial-timeout.txt",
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
        if (result.status !== "ok") return;
        assert.ok(result.prototype.document!.screens.length);
        assert.equal(
          result.prototype.documentValidation?.status,
          stage === "repair" ? "repair_failed" : "audit_incomplete",
        );
        assert.equal(calls, stage === "repair" ? 3 : 2);
        if (stage === "later_part")
          assert.ok(result.prototype.documentMetrics!.coveragePercent < 100);
      },
      async () => {
        calls++;
        if (calls === 1) return response();
        if (stage === "repair" && calls === 2)
          return response({
            assessed_aspects: ASPECTS,
            requirements: [
              {
                id: "r",
                aspect: "fields",
                requirement: "Registrasi Android",
                source_quote: "Registrasi Android",
                status: "missing",
                target_ids: [],
              },
            ],
          });
        throw timeout();
      },
    );
  });
test("client idle watchdog exits a stalled stream, cancels it and keeps delivered previews", async () => {
  let cancelled = false;
  const events: string[] = [];
  await mocked(
    async () => {
      await assert.rejects(
        requestGeneration(
          "/api/parse-brd",
          {},
          (event) => events.push(event.type),
          { idleMs: 15 },
        ),
        GenerationIdleError,
      );
      assert.deepEqual(events, ["preview"]);
      assert.equal(cancelled, true);
    },
    async () =>
      new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(
              new TextEncoder().encode(
                JSON.stringify({
                  type: "preview",
                  prototype: {},
                  guardrail: {},
                }) + "\n",
              ),
            );
          },
          cancel() {
            cancelled = true;
          },
        }),
        { headers: { "content-type": "application/x-ndjson" } },
      ),
  );
});
test("client exits on a terminal event even when transport does not close", async () => {
  for (const type of ["done", "error"] as const) {
    let cancelled = false;
    await mocked(
      async () => {
        const result = await requestGeneration("/api/parse-brd", {}, () => {}, {
          idleMs: 100,
        });
        assert.equal(result.type, type);
        assert.equal(cancelled, true);
      },
      async () =>
        new Response(
          new ReadableStream({
            start(c) {
              c.enqueue(
                new TextEncoder().encode(
                  JSON.stringify(
                    type === "done"
                      ? { type, prototype: {}, guardrail: {} }
                      : { type, error: "timeout" },
                  ) + "\n",
                ),
              );
            },
            cancel() {
              cancelled = true;
            },
          }),
          { headers: { "content-type": "application/x-ndjson" } },
        ),
    );
  }
});
test("client cancellation exits even before response headers arrive", async () => {
  const control = new AbortController();
  await mocked(
    async () => {
      const result = requestGeneration("/api/parse-brd", {}, () => {}, {
        signal: control.signal,
      });
      control.abort(new GenerationCancelledError());
      await assert.rejects(result, GenerationCancelledError);
    },
    async () => new Promise(() => {}),
  );
});
