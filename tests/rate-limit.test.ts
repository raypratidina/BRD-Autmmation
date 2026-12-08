import test from "node:test";
import { POST } from "../src/app/api/parse-brd/route";
import assert from "node:assert/strict";
import { providerError } from "../src/lib/provider-error";
import { generateDynamicPrototype } from "../src/lib/codegen-generator";
import { mobileDocument } from "./fixtures";

const limited = (message: string, retry = "65", status = 429) =>
  new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { "retry-after": retry },
  });
const success = () =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify(mobileDocument) } }],
    }),
  );

test("Groq limits expose safe numeric details and a useful retry delay", async () => {
  const error = await providerError(
    limited(
      "Rate limit reached for org_PRIVATE on tokens per minute (TPM): Limit 8,000, Used 7000, Requested 2000. Please try again in 55s.",
    ),
    "groq",
    "openai/gpt-oss-120b",
    "validate",
  );
  assert.match(error.message, /token per menit/);
  assert.match(error.message, /8\.000/);
  assert.match(error.message, /7\.000/);
  assert.match(error.message, /2\.000/);
  assert.equal(error.retryAfterSeconds, 65);
  assert.equal(error.retryable, false);
  assert.doesNotMatch(error.message, /PRIVATE/);
  assert.equal(error.events[0].stage, "validate");
  const schemaError = await providerError(
    new Response(
      JSON.stringify({
        error: {
          code: "json_validate_failed",
          message: "Private failed generation",
        },
      }),
      { status: 400 },
    ),
    "groq",
    "model",
    "generate",
  );
  assert.match(schemaError.message, /Struktur JSON.*skema/);
  assert.doesNotMatch(schemaError.message, /Private/);
});

test("oversized requests and daily quota exhaustion are not retried automatically", async () => {
  for (const [message, status] of [
    [
      "Request too large on tokens per minute (TPM): Limit 8000, Requested 9000",
      413,
    ],
    [
      "Rate limit reached on tokens per day (TPD): Limit 200000, Used 200000, Requested 100",
      429,
    ],
  ] as const) {
    const error = await providerError(
      limited(message, "1", status),
      "groq",
      "model",
      "generate",
    );
    assert.equal(error.retryable, false);
    if (status === 413) assert.match(error.message, /Bagi dokumen/);
    else assert.match(error.message, /harian/);
  }
});

for (const phase of ["generate", "validate"] as const)
  test(`rate-limit history retains each actual model and the ${phase} stage`, async () => {
    const oldFetch = global.fetch;
    const oldKey = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = "test";
    const requests: any[] = [];
    global.fetch = async (_url, options) => {
      const body = JSON.parse(String(options?.body));
      requests.push(body);
      if (
        phase === "validate" &&
        body.response_format.json_schema.name === "brd_ui_document"
      )
        return success();
      return limited(
        "Rate limit reached on tokens per minute (TPM): Limit 8000, Used 7999, Requested 500",
      );
    };
    try {
      const result = await generateDynamicPrototype(
        "Aplikasi Android dengan satu halaman Beranda.",
        "synthetic.txt",
        undefined,
        1,
        undefined,
        [],
        "groq",
        "builtin",
        undefined,
        phase === "validate",
      );
      const limits =
        result.status === "token_limit"
          ? result.tokenLimit
          : result.prototype.tokenLimit!;
      if (phase === "validate") {
        assert.equal(result.status, "ok");
        if (result.status === "ok")
          assert.equal(
            result.prototype.documentValidation?.status,
            "audit_incomplete",
          );
      } else assert.equal(result.status, "token_limit");
      assert.deepEqual(
        limits.events.map((e) => e.modelId),
        ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
      );
      assert.ok(limits.events.every((e) => e.stage === phase));
      if (result.status === "token_limit")
        assert.equal(limits.retryAfterSeconds, 65);
      assert.ok(
        requests.every(
          (r) =>
            r.max_completion_tokens >= 768 && r.max_completion_tokens <= 3072,
        ),
      );
      assert.ok(
        requests.every((r) => !r.messages[0].content.includes("JSON Schema:")),
      );
      assert.equal(requests.length, phase === "validate" ? 4 : 3);
    } finally {
      global.fetch = oldFetch;
      if (oldKey === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = oldKey;
    }
  });

test("a brief provider cooldown is retried once without changing models", async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test";
  let count = 0;
  const progress: string[] = [];
  const models: string[] = [];
  global.fetch = async (_url, options) => {
    models.push(JSON.parse(String(options?.body)).model);
    return ++count === 1
      ? limited("Rate limit reached on requests per minute (RPM)", "0.01")
      : success();
  };
  try {
    const result = await generateDynamicPrototype(
      "Aplikasi Android",
      "synthetic.md",
      undefined,
      1,
      (e) => progress.push(e.label),
      [],
      "groq",
    );
    assert.equal(result.status, "ok");
    assert.equal(count, 2);
    assert.deepEqual(models, ["openai/gpt-oss-120b", "openai/gpt-oss-120b"]);
    assert.ok(progress.includes("Menunggu batas sementara provider"));
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
});

test("invalid credentials stop after one request instead of trying every model", async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test";
  let count = 0;
  global.fetch = async () => {
    count++;
    return new Response("unauthorized", { status: 401 });
  };
  try {
    await assert.rejects(
      generateDynamicPrototype(
        "Android",
        "test.md",
        undefined,
        1,
        undefined,
        [],
        "groq",
      ),
      /API key Groq.*401/,
    );
    assert.equal(count, 1);
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
});

test("JSON and NDJSON preserve oversized-request status 413", async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test";
  global.fetch = async () =>
    limited(
      "Request too large on tokens per minute (TPM): Limit 8000, Requested 9000",
      "1",
      413,
    );
  try {
    for (const stream of [false, true]) {
      const res = await POST(
        new Request("http://localhost/api/parse-brd", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(stream ? { "x-stream-progress": "1" } : {}),
          },
          body: JSON.stringify({ text: "Aplikasi Android", provider: "groq" }),
        }),
      );
      const raw = await res.text();
      const data = stream
        ? raw
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line))
            .find((e) => e.type === "error")
        : JSON.parse(raw);
      assert.equal(stream ? data.statusCode : res.status, 413);
      assert.equal(data.tokenLimit.events.length, 1);
      assert.ok(data.tokenLimit.events.every((e: any) => e.statusCode === 413));
      assert.match(data.error, /Bagi dokumen/);
      assert.equal(data.prototype, undefined);
    }
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
});
