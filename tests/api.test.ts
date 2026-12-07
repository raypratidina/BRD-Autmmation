import test from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { POST } from "../src/app/api/parse-brd/route";
import { mobileDocument } from "./fixtures";

test("JSON and streamed APIs accept image-only BRDs and expose visual metrics", async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test-only";
  const calls: any[] = [];
  global.fetch = async (_url, options) => {
    const body = JSON.parse(String(options?.body));
    calls.push(body);
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: Array.isArray(body.messages[1].content)
                ? "Wireframe Android, daftar pesan dan navigasi bawah"
                : JSON.stringify(mobileDocument),
            },
          },
        ],
      }),
    );
  };
  try {
    for (const stream of [false, true]) {
      const canvas = createCanvas(390, 800);
      const form = new FormData();
      form.append(
        "file",
        new File([new Uint8Array(canvas.toBuffer("image/png"))], "scan.png", {
          type: "image/png",
        }),
      );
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
      assert.equal(result.prototype.project_metadata.device_target, "mobile");
      assert.equal(result.prototype.documentMetrics.visualsAnalyzed, 1);
      assert.ok(result.guardrail.passed);
      assert.doesNotMatch(raw, /data:image/);
    }
    assert.equal(
      calls.filter((call) => Array.isArray(call.messages[1].content)).length,
      2,
    );
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
});
test("empty input, invalid files, and unconfigured provider return clear errors", async () => {
  const oldKey = process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  try {
    const empty = await POST(
      new Request("http://localhost/api/parse-brd", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "" }),
      }),
    );
    assert.equal(empty.status, 400);
    const missingKey = await POST(
      new Request("http://localhost/api/parse-brd", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "Aplikasi Android" }),
      }),
    );
    assert.match((await missingKey.json()).error, /API Key/);
    assert.notEqual(missingKey.status, 429);
    const form = new FormData();
    form.append("file", new File(["test"], "legacy.doc"));
    const unsupported = await POST(
      new Request("http://localhost/api/parse-brd", {
        method: "POST",
        body: form,
      }),
    );
    assert.equal(unsupported.status, 400);
  } finally {
    if (oldKey !== undefined) process.env.GROQ_API_KEY = oldKey;
  }
});
