import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { POST } from "../src/app/api/parse-brd/route";
import { createDocxFixture } from "./docx-fixture";
import { mobileDocument } from "./fixtures";
import { ASPECTS } from "../src/lib/engine/document-coverage";

test("JSON and streamed APIs send only extracted DOCX text to the provider", async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test";
  const calls: any[] = [];
  global.fetch = async (_url, options) => {
    const body = JSON.parse(String(options?.body));
    calls.push(body);
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify(
                body.response_format?.json_schema?.name ===
                  "brd_document_coverage"
                  ? {
                      assessed_aspects: ASPECTS,
                      requirements: [
                        {
                          id: "r1",
                          aspect: "device",
                          requirement: "Aplikasi Android",
                          source_quote: "BRD Aplikasi Android",
                          status: "covered",
                          target_ids: [mobileDocument.screens[0].id],
                        },
                      ],
                    }
                  : mobileDocument,
              ),
            },
          },
        ],
      }),
    );
  };
  try {
    for (const stream of [false, true]) {
      const form = new FormData();
      form.append(
        "file",
        new File([new Uint8Array(await createDocxFixture())], "brd.docx"),
      );
      form.append("provider", "groq");
      const response = await POST(
        new Request("http://localhost/api/parse-brd", {
          method: "POST",
          headers: stream ? { "x-stream-progress": "1" } : {},
          body: form,
        }),
      );
      assert.equal(response.status, 200);
      const raw = await response.text();
      const result = stream
        ? raw
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line))
            .find((line) => line.type === "done")
        : JSON.parse(raw);
      assert.ok(result?.prototype);
      assert.equal(result.prototype.documentValidation.status, "passed");
      assert.equal(result.prototype.tokenUsage.requests, stream ? 0 : 2);
      assert.equal(result.prototype.tokenUsage.cacheHits, stream ? 2 : 0);
      assert.equal(result.prototype.documentMetrics.readSource, "text_only");
      assert.ok(
        ["docling", "builtin"].includes(
          result.prototype.documentMetrics.parser,
        ),
      );
      if (process.env.BRD_PARSER === "docling") {
        assert.equal(result.prototype.documentMetrics.parser, "docling");
        assert.equal(result.prototype.documentMetrics.parserVersion, "2.156.0");
      }
      assert.equal(result.prototype.designGuidance.skill, "ui-ux-pro-max");
      assert.ok(result.prototype.designGuidance.ruleIds.length > 0);
      assert.equal(
        Object.hasOwn(result.prototype.documentMetrics, "visualsAnalyzed"),
        false,
      );
      assert.ok(result.guardrail.passed);
      assert.doesNotMatch(raw, /data:image/);
    }
    assert.equal(calls.length, 2);
    assert.ok(
      calls
        .filter(
          (call) =>
            call.response_format?.json_schema?.name !== "brd_document_coverage",
        )
        .every((call) =>
          call.messages[0].content.includes(
            "UI UX Pro Max — panduan desain aktif",
          ),
        ),
    );
    assert.ok(
      calls.every((call) =>
        call.messages.every(
          (message: any) => typeof message.content === "string",
        ),
      ),
    );
    assert.match(calls[0].messages[1].content, /BRD Aplikasi Android/);
    assert.doesNotMatch(
      JSON.stringify(calls),
      /image_url|data:image|IMAGE_ONLY_SECRET/,
    );
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
});
test("image uploads and scan-only PDFs fail before any provider call", async () => {
  const oldFetch = global.fetch;
  let calls = 0;
  global.fetch = async () => {
    calls++;
    throw new Error("Provider must not be called");
  };
  try {
    const pdf = await PDFDocument.create();
    pdf.addPage([390, 800]);
    for (const stream of [false, true])
      for (const file of [
        { name: "image.png", bytes: Buffer.from("image") },
        { name: "scan.pdf", bytes: Buffer.from(await pdf.save()) },
      ]) {
        const form = new FormData();
        form.append("file", new File([new Uint8Array(file.bytes)], file.name));
        const response = await POST(
          new Request("http://localhost/api/parse-brd", {
            method: "POST",
            headers: stream ? { "x-stream-progress": "1" } : {},
            body: form,
          }),
        );
        if (stream) {
          const events = (await response.text())
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line));
          assert.equal(
            events.find((event) => event.type === "error").statusCode,
            400,
          );
          assert.ok(!events.some((event) => event.type === "done"));
        } else {
          assert.equal(response.status, 400);
          assert.match((await response.json()).error, /teks|gambar/i);
        }
      }
    assert.equal(calls, 0);
  } finally {
    global.fetch = oldFetch;
  }
});
test("empty input, unsupported documents and missing provider configuration have clear errors", async () => {
  const oldKey = process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  try {
    const request = (text: string) =>
      new Request("http://localhost/api/parse-brd", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, provider: "groq" }),
      });
    assert.equal((await POST(request(""))).status, 400);
    const missing = await POST(request("Aplikasi Android"));
    assert.match((await missing.json()).error, /API Key/);
    assert.notEqual(missing.status, 429);
    const form = new FormData();
    form.append("file", new File(["test"], "legacy.doc"));
    assert.equal(
      (
        await POST(
          new Request("http://localhost/api/parse-brd", {
            method: "POST",
            body: form,
          }),
        )
      ).status,
      400,
    );
  } finally {
    if (oldKey !== undefined) process.env.GROQ_API_KEY = oldKey;
  }
});

test("incomplete initial audits return a repaired prototype through JSON and NDJSON without re-auditing", async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test";
  global.fetch = async (_url, options) => {
    const body = JSON.parse(String(options?.body));
    let result: unknown = mobileDocument;
    if (body.response_format?.json_schema?.name === "brd_document_coverage") {
      const fixed = JSON.parse(body.messages[1].content).fixed_inventory;
      result = {
        assessed_aspects: ASPECTS,
        requirements: fixed || [
          {
            id: "r1",
            aspect: "fields",
            requirement: "Formulir registrasi",
            source_quote: "formulir registrasi",
            status: "missing",
            target_ids: [],
          },
        ],
      };
    }
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(result) } }],
      }),
    );
  };
  try {
    for (const stream of [false, true]) {
      const form = new FormData();
      form.append(
        "file",
        new File(["Aplikasi Android memiliki formulir registrasi."], "brd.txt"),
      );
      form.append("provider", "groq");
      const res = await POST(
        new Request("http://localhost/api/parse-brd", {
          method: "POST",
          headers: stream ? { "x-stream-progress": "1" } : {},
          body: form,
        }),
      );
      const raw = await res.text();
      const events = stream
        ? raw
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line))
        : [JSON.parse(raw)];
      const done = stream ? events.find((e) => e.type === "done") : events[0];
      assert.equal(res.status, 200);
      assert.equal(
        done.prototype.documentValidation.status,
        "repaired_unverified",
      );
      assert.equal(done.prototype.documentValidation.repairAttempts, 1);
      assert.equal(
        done.prototype.documentValidation.postRepairAudit,
        "skipped",
      );
      assert.equal(
        done.prototype.documentValidation.requirements[0].status,
        "missing",
      );
      assert.equal(
        done.prototype.tokenUsage.stages.find(
          (s: any) => s.stage === "validate",
        ).requests,
        1,
      );
      assert.equal(
        done.prototype.documentValidation.requirements[0].source_quote,
        "formulir registrasi",
      );
      assert.ok(done.prototype.document.screens.length > 0);
      assert.ok(!events.some((e) => e.type === "error"));
    }
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
});
