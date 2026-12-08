import test from "node:test";
import assert from "node:assert/strict";
import { generateDynamicPrototype } from "../src/lib/codegen-generator";
import { mobileDocument } from "./fixtures";

test("pipeline extracts JSON from plain text only and retains device metadata", async () => {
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
            finish_reason: "stop",
            message: { content: JSON.stringify(mobileDocument) },
          },
        ],
      }),
    );
  };
  try {
    const generated = await generateDynamicPrototype(
      "Aplikasi Android\n![gambar](data:image/png;base64,SECRETIMAGE)",
      "brd.md",
      undefined,
      1,
      undefined,
      [],
      "groq",
    );
    assert.equal(generated.status, "ok");
    if (generated.status !== "ok") return;
    assert.equal(calls.length, 1);
    assert.equal(calls[0].response_format.type, "json_schema");
    assert.equal(generated.prototype.documentMetrics?.readSource, "text_only");
    assert.equal(generated.prototype.designGuidance?.skill, "ui-ux-pro-max");
    assert.ok(generated.prototype.designGuidance?.ruleIds.length);
    assert.ok(
      calls.every((call) =>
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
    assert.doesNotMatch(
      JSON.stringify(calls),
      /image_url|data:image|SECRETIMAGE|BUKTI VISION/,
    );
    assert.deepEqual(
      generated.prototype.project_metadata,
      mobileDocument.project_metadata,
    );
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
});
test("schema errors retry while quota and authentication errors stay distinguishable", async () => {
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
test("empty and image-only text never starts model inference", async () => {
  const oldFetch = global.fetch;
  let calls = 0;
  global.fetch = async () => {
    calls++;
    throw new Error("Must not run");
  };
  try {
    for (const text of ["", "   ", "![gambar](data:image/png;base64,SECRET)"])
      await assert.rejects(
        generateDynamicPrototype(text, "image.md"),
        /tidak memiliki teks/,
      );
    assert.equal(calls, 0);
  } finally {
    global.fetch = oldFetch;
  }
});
