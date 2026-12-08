import test from "node:test";
import assert from "node:assert/strict";
import {
  getActiveProvider,
  getProviderCandidates,
  resolveProviderModel,
  verifyProviderKey,
} from "../src/lib/ai-provider";
import {
  generateDynamicPrototype,
  iterateDynamicPrototype,
} from "../src/lib/codegen-generator";
import {
  GET as keyStatus,
  POST as saveKey,
} from "../src/app/api/settings/api-key/route";
import { POST as parseBrd } from "../src/app/api/parse-brd/route";
import { mobileDocument } from "./fixtures";

test("OpenRouter key verification uses authenticated metadata endpoint, status never exposes secrets", async () => {
  const oldFetch = global.fetch;
  const saved = {
    AI_PROVIDER: process.env.AI_PROVIDER,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
  };
  process.env.OPENROUTER_API_KEY = "sk-or-v1-test-secret-1234";
  delete process.env.GROQ_API_KEY;
  delete process.env.AI_PROVIDER;
  const urls: string[] = [];
  global.fetch = async (url, options) => {
    urls.push(String(url));
    assert.equal(
      (options?.headers as Record<string, string>).Authorization,
      "Bearer sk-or-v1-test-secret-1234",
    );
    return new Response(JSON.stringify({ data: { limit_remaining: 0 } }));
  };
  try {
    assert.equal(getActiveProvider(), "groq");
    process.env.AI_PROVIDER = "openrouter";
    assert.equal(getActiveProvider(), "openrouter");
    assert.equal(
      await verifyProviderKey("openrouter", process.env.OPENROUTER_API_KEY),
      true,
    );
    assert.deepEqual(urls, ["https://openrouter.ai/api/v1/key"]);
    const raw = await (await keyStatus()).text();
    assert.doesNotMatch(raw, /test-secret/);
    assert.equal(JSON.parse(raw).openrouter.configured, true);
    assert.equal(
      resolveProviderModel("openrouter", "openai/gpt-oss-120b"),
      "openrouter/free",
    );
    const invalid = await saveKey(
      new Request("http://localhost/api/settings/api-key", {
        method: "POST",
        body: JSON.stringify({ provider: "unknown", apiKey: "test" }),
      }),
    );
    assert.equal(invalid.status, 400);
    const badInput = await saveKey(
      new Request("http://localhost/api/settings/api-key", {
        method: "POST",
        body: JSON.stringify({
          provider: "openrouter",
          apiKey: "invalid\nkey",
        }),
      }),
    );
    assert.equal(badInput.status, 400);
  } finally {
    global.fetch = oldFetch;
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("OpenRouter sends text-only schema requests and retains the provider for revisions", async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "test-openrouter-only";
  const calls: { url: string; body: any; authorization: string }[] = [];
  global.fetch = async (url, options) => {
    const body = JSON.parse(String(options?.body));
    calls.push({
      url: String(url),
      body,
      authorization: (options?.headers as Record<string, string>).Authorization,
    });
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(mobileDocument) } }],
      }),
    );
  };
  try {
    const result = await generateDynamicPrototype(
      "Aplikasi Android",
      "brd.md",
      "nvidia/nemotron-3.5-super-vl:free",
      1,
      undefined,
      [],
      "openrouter",
    );
    assert.equal(result.status, "ok");
    if (result.status !== "ok") return;
    assert.equal(result.prototype.generatedBy, "openrouter");
    assert.equal(result.prototype.documentMetrics?.readSource, "text_only");
    assert.equal(result.prototype.designGuidance?.skill, "ui-ux-pro-max");
    await iterateDynamicPrototype(result.prototype, "Perjelas judul");
    assert.equal(calls.length, 2);
    assert.ok(
      calls.every((call) =>
        call.body.messages[0].content.includes(
          "UI UX Pro Max — panduan desain aktif",
        ),
      ),
    );
    assert.ok(
      calls.every(
        (call) =>
          call.url === "https://openrouter.ai/api/v1/chat/completions" &&
          call.authorization === "Bearer test-openrouter-only",
      ),
    );
    assert.ok(
      calls.every((call) =>
        call.body.messages.every(
          (message: any) => typeof message.content === "string",
        ),
      ),
    );
    assert.equal(calls[0].body.provider.require_parameters, true);
    assert.equal(calls[0].body.response_format.type, "json_schema");
    assert.equal(calls[0].body.max_tokens, 12000);
    assert.equal(calls[0].body.max_completion_tokens, undefined);
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = oldKey;
  }
});
test("OpenRouter failover stays free and insufficient credits are reported accurately", async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "test";
  try {
    const models: string[] = [];
    global.fetch = async (url, options) => {
      assert.match(String(url), /openrouter/);
      models.push(JSON.parse(String(options?.body)).model);
      return models.length === 1
        ? new Response("unavailable", { status: 503 })
        : new Response(
            JSON.stringify({
              choices: [
                { message: { content: JSON.stringify(mobileDocument) } },
              ],
            }),
          );
    };
    assert.equal(
      (
        await generateDynamicPrototype(
          "Android",
          "test.md",
          undefined,
          1,
          undefined,
          [],
          "openrouter",
        )
      ).status,
      "ok",
    );
    assert.deepEqual(models, [
      "openrouter/free",
      "nvidia/nemotron-3.5-super-vl:free",
    ]);
    global.fetch = async () =>
      new Response("insufficient credits", { status: 402 });
    await assert.rejects(
      generateDynamicPrototype(
        "Android",
        "test.md",
        undefined,
        1,
        undefined,
        [],
        "openrouter",
      ),
      /Saldo OpenRouter tidak mencukupi/,
    );
    delete process.env.OPENROUTER_API_KEY;
    const response = await parseBrd(
      new Request("http://localhost/api/parse-brd", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "Android", provider: "openrouter" }),
      }),
    );
    assert.match(
      (await response.json()).error,
      /OPENROUTER_API_KEY belum dipasang/,
    );
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = oldKey;
  }
});
test("legacy Vision environment settings cannot trigger image analysis", async () => {
  const oldFetch = global.fetch;
  const saved = {
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    OPENROUTER_VISION_MODEL: process.env.OPENROUTER_VISION_MODEL,
    GROQ_VISION_MODEL: process.env.GROQ_VISION_MODEL,
  };
  process.env.OPENROUTER_API_KEY = "test";
  process.env.OPENROUTER_VISION_MODEL = "deepseek/deepseek-v4.1-flash-1017";
  process.env.GROQ_VISION_MODEL = "invalid-vision-model";
  const calls: any[] = [];
  global.fetch = async (_url, options) => {
    calls.push(JSON.parse(String(options?.body)));
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(mobileDocument) } }],
      }),
    );
  };
  try {
    await generateDynamicPrototype(
      "Aplikasi Android ![gambar](data:image/png;base64,SECRET)",
      "brd.md",
      "openrouter/free",
      1,
      undefined,
      [],
      "openrouter",
    );
    assert.equal(calls.length, 1);
    assert.equal(calls[0].model, "openrouter/free");
    assert.doesNotMatch(JSON.stringify(calls), /image_url|data:image|SECRET/);
    assert.ok(
      calls[0].messages.every(
        (message: any) => typeof message.content === "string",
      ),
    );
  } finally {
    global.fetch = oldFetch;
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
test("DeepSeek works when selected while free requests never fall back to paid models", async () => {
  const deepseek = "deepseek/deepseek-v4.1-flash-1017";
  assert.equal(resolveProviderModel("openrouter", deepseek), deepseek);
  assert.ok(
    !getProviderCandidates("openrouter", "openrouter/free").includes(deepseek),
  );
  assert.equal(getProviderCandidates("openrouter", deepseek)[0], deepseek);
  assert.deepEqual(
    getProviderCandidates("openrouter", "openrouter/free", [
      "openrouter/free",
      "nvidia/nemotron-3.5-super-vl:free",
    ]),
    [],
  );
  const oldFetch = global.fetch;
  const oldKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "test";
  const calls: any[] = [];
  global.fetch = async (_url, options) => {
    calls.push(JSON.parse(String(options?.body)));
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(mobileDocument) } }],
      }),
    );
  };
  try {
    const result = await generateDynamicPrototype(
      "Aplikasi Android",
      "test.md",
      deepseek,
      1,
      undefined,
      [],
      "openrouter",
    );
    assert.equal(result.status, "ok");
    if (result.status === "ok")
      assert.equal(result.prototype.modelUsed, deepseek);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].model, deepseek);
    assert.equal(calls[0].response_format.json_schema.strict, true);
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = oldKey;
  }
});
