import test from "node:test";
import assert from "node:assert/strict";
import {
  generateDynamicPrototype,
  iterateDynamicPrototype,
} from "../src/lib/codegen-generator";
import { mobileDocument } from "./fixtures";
import type { BrdVisual } from "../src/lib/engine/types";

test("pipeline forwards all images in batches, extracts JSON and preserves metadata on iteration", async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.GROQ_API_KEY;
  const calls: Record<string, any>[] = [];
  process.env.GROQ_API_KEY = "test-key-never-sent";
  global.fetch = async (_url, options) => {
    const body = JSON.parse(String(options?.body));
    calls.push(body);
    const vision = Array.isArray(body.messages[1].content);
    return new Response(
      JSON.stringify({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content: vision
                ? "Wireframe Android: frame 390x844, app bar, feed, bottom navigation."
                : JSON.stringify(mobileDocument),
            },
          },
        ],
      }),
    );
  };
  try {
    const visuals: BrdVisual[] = Array.from({ length: 4 }, (_, i) => ({
      source: `Halaman ${i + 1}`,
      dataUrl: "data:image/png;base64,fixture",
      width: 595,
      height: 842,
    }));
    const generated = await generateDynamicPrototype(
      "Aplikasi Android",
      "brd.pdf",
      undefined,
      4,
      undefined,
      visuals,
    );
    assert.equal(generated.status, "ok");
    if (generated.status !== "ok") return;
    assert.equal(calls.length, 3);
    assert.equal(calls[0].model, "qwen/qwen3.8-27b");
    assert.equal(
      calls[0].messages[1].content.filter((p: any) => p.type === "image_url")
        .length,
      3,
    );
    assert.equal(
      calls[1].messages[1].content.filter((p: any) => p.type === "image_url")
        .length,
      1,
    );
    assert.equal(calls[2].response_format.type, "json_schema");
    assert.match(calls[2].messages[1].content, /frame 390x844/);
    assert.equal(generated.prototype.project_metadata?.device_target, "mobile");
    assert.equal(generated.prototype.documentMetrics?.visualsAnalyzed, 4);
    const revised = await iterateDynamicPrototype(
      generated.prototype,
      "Ubah judul menjadi Ruang Kita",
    );
    assert.equal(revised.status, "ok");
    if (revised.status === "ok")
      assert.equal(revised.prototype.project_metadata?.device_target, "mobile");
    assert.match(calls[3].messages[1].content, /"device_target":"mobile"/);
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
});
test("schema-invalid model output retries, quota and authentication errors remain distinguishable", async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test";
  try {
    let count = 0;
    global.fetch = async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify(
                  ++count === 1 ? { screens: "invalid" } : mobileDocument,
                ),
              },
            },
          ],
        }),
      );
    assert.equal(
      (await generateDynamicPrototype("Android", "test.md")).status,
      "ok",
    );
    assert.equal(count, 2);
    global.fetch = async () => new Response("limited", { status: 429 });
    assert.equal(
      (await generateDynamicPrototype("Android", "test.md")).status,
      "token_limit",
    );
    global.fetch = async () => new Response("unauthorized", { status: 401 });
    await assert.rejects(generateDynamicPrototype("Android", "test.md"), /401/);
    delete process.env.GROQ_API_KEY;
    await assert.rejects(
      generateDynamicPrototype("Android", "test.md"),
      /API Key/,
    );
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
});
test("failed Vision is surfaced instead of claiming images were analyzed", async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test";
  global.fetch = async () => new Response("failed", { status: 503 });
  try {
    await assert.rejects(
      generateDynamicPrototype("", "scan.pdf", undefined, 1, undefined, [
        {
          source: "Scan",
          dataUrl: "data:image/png;base64,test",
          width: 390,
          height: 800,
        },
      ]),
      /503/,
    );
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
});
