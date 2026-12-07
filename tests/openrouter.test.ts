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

test("OpenRouter handles Vision, schema extraction and revisions using its own key and models", async () => {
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
        choices: [
          {
            message: {
              content: Array.isArray(body.messages[1].content)
                ? "Android, feed dan bottom navigation"
                : JSON.stringify(mobileDocument),
            },
          },
        ],
      }),
    );
  };
  try {
    const result = await generateDynamicPrototype(
      "Aplikasi Android",
      "brd.pdf",
      "nvidia/nemotron-3.5-super-vl:free",
      1,
      undefined,
      [
        {
          source: "Wireframe",
          dataUrl: "data:image/jpeg;base64,test",
          width: 390,
          height: 800,
        },
      ],
      [],
      "openrouter",
    );
    assert.equal(result.status, "ok");
    if (result.status !== "ok") return;
    assert.equal(result.prototype.generatedBy, "openrouter");
    assert.equal(
      result.prototype.documentMetrics?.visionModel,
      "nvidia/nemotron-3.5-super-vl:free",
    );
    await iterateDynamicPrototype(result.prototype, "Perjelas judul");
    assert.equal(calls.length, 3);
    assert.ok(
      calls.every(
        (call) =>
          call.url === "https://openrouter.ai/api/v1/chat/completions" &&
          call.authorization === "Bearer test-openrouter-only",
      ),
    );
    assert.equal(calls[0].body.messages[1].content[1].type, "image_url");
    assert.equal(calls[1].body.provider.require_parameters, true);
    assert.equal(calls[1].body.response_format.type, "json_schema");
    assert.equal(calls[1].body.max_tokens, 12000);
    assert.equal(calls[1].body.max_completion_tokens, undefined);
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = oldKey;
  }
});

test("OpenRouter failover stays on OpenRouter and insufficient credits are reported accurately", async () => {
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

test("OpenRouter default, stale paid selections and Vision env overrides stay free", async () => {
  const { AVAILABLE_MODELS } = await import("../src/lib/models");
  const { analyzeVisuals } = await import("../src/lib/codegen-generator");
  const oldFetch = global.fetch;
  const oldVision = process.env.OPENROUTER_VISION_MODEL;
  const oldModel = process.env.OPENROUTER_MODEL;
  process.env.OPENROUTER_MODEL = "google/gemini-3-flash-preview";
  process.env.OPENROUTER_VISION_MODEL = "openai/gpt-4.1-mini";
  const calls: any[] = [];
  global.fetch = async (_url, options) => {
    calls.push(JSON.parse(String(options?.body)));
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: "Wireframe Android" } }],
      }),
    );
  };
  try {
    assert.equal(
      resolveProviderModel("openrouter", "openai/gpt-4.1-mini"),
      "openrouter/free",
    );
    assert.ok(
      getProviderCandidates("openrouter").every(
        (id) => id === "openrouter/free" || id.endsWith(":free"),
      ),
    );
    await analyzeVisuals(
      [
        {
          source: "Wireframe",
          dataUrl: "data:image/png;base64,test",
          width: 390,
          height: 800,
        },
      ],
      "test",
      undefined,
      "openrouter",
    );
    assert.equal(calls[0].model, "openrouter/free");
  } finally {
    global.fetch = oldFetch;
    for (const [name, value] of Object.entries({
      OPENROUTER_VISION_MODEL: oldVision,
      OPENROUTER_MODEL: oldModel,
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("DeepSeek is available explicitly while free requests never fall back to paid models", async () => {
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
  const oldVision = process.env.OPENROUTER_VISION_MODEL;
  process.env.OPENROUTER_API_KEY = "test";
  process.env.OPENROUTER_VISION_MODEL = deepseek;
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
                ? "Wireframe Android"
                : JSON.stringify(mobileDocument),
            },
          },
        ],
      }),
    );
  };
  try {
    const { analyzeVisuals } = await import("../src/lib/codegen-generator");
    await analyzeVisuals(
      [
        {
          source: "Wireframe",
          dataUrl: "data:image/png;base64,test",
          width: 390,
          height: 800,
        },
      ],
      "test",
      undefined,
      "openrouter",
      "openrouter/free",
    );
    assert.equal(calls.pop().model, "openrouter/free");
    const result = await generateDynamicPrototype(
      "Aplikasi Android",
      "test.md",
      deepseek,
      1,
      undefined,
      [],
      [],
      "openrouter",
    );
    assert.equal(result.status, "ok");
    if (result.status === "ok")
      assert.equal(result.prototype.modelUsed, deepseek);
    assert.equal(calls[0].model, deepseek);
    assert.equal(calls[0].response_format.json_schema.strict, true);
  } finally {
    global.fetch = oldFetch;
    for (const [name, value] of Object.entries({
      OPENROUTER_API_KEY: oldKey,
      OPENROUTER_VISION_MODEL: oldVision,
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
