import test from "node:test";
import assert from "node:assert/strict";
import {
  generateDynamicPrototype,
  OutputTruncatedError,
} from "../src/lib/codegen-generator";
import { clearGenerationCache } from "../src/lib/generation-cache";
import { getTokenUsage } from "../src/lib/token-usage";
import { buildUiUxGuidance } from "../src/lib/engine/ui-ux-pro-max";
import {
  ASPECTS,
  auditDocument,
  sourceChunks,
  DocumentCoverageError,
} from "../src/lib/engine/document-coverage";
import { mobileDocument } from "./fixtures";

const usage = {
  prompt_tokens: 500,
  completion_tokens: 200,
  completion_tokens_details: { reasoning_tokens: 50 },
};
const answer = (finish_reason = "stop") =>
  new Response(
    JSON.stringify({
      choices: [
        { finish_reason, message: { content: JSON.stringify(mobileDocument) } },
      ],
      usage,
    }),
  );

async function mocked(
  work: (calls: any[]) => Promise<void>,
  response: () => Response = answer,
) {
  const oldFetch = global.fetch;
  const oldKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test-efficiency";
  clearGenerationCache();
  const calls: any[] = [];
  global.fetch = async (_url, options) => {
    calls.push(JSON.parse(String(options?.body)));
    return response();
  };
  try {
    await work(calls);
  } finally {
    global.fetch = oldFetch;
    clearGenerationCache();
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
}

test("long source is prepared locally without summary requests or dropping the tail", async () => {
  await mocked(async (calls) => {
    const source =
      "Kebutuhan aplikasi Android.\n".repeat(600) + "AKHIR_DOKUMEN";
    const result = await generateDynamicPrototype(
      source,
      "long.txt",
      undefined,
      1,
      undefined,
      [],
      "groq",
    );
    assert.equal(result.status, "ok");
    assert.ok(calls.length > 1);
    assert.ok(
      calls.some((call) => call.messages[1].content.includes("AKHIR_DOKUMEN")),
    );
    assert.ok(
      calls.every((call) => !call.messages[1].content.includes(source)),
    );
    assert.equal(calls[0].reasoning_effort, "low");
    if (result.status === "ok") {
      assert.equal(
        result.prototype.tokenUsage?.totalTokens,
        700 * calls.length,
      );
      assert.equal(
        result.prototype.tokenUsage?.reasoningTokens,
        50 * calls.length,
      );
      assert.equal(result.prototype.tokenUsage?.requests, calls.length);
      assert.ok(
        !result.prototype.tokenUsage?.stages.some(
          (r) => r.stage === "prepare" && r.requests,
        ),
      );
    }
  });
});

test("truncated successful HTTP responses consume tokens once and do not cascade to other models", async () => {
  await mocked(
    async (calls) => {
      await assert.rejects(
        generateDynamicPrototype(
          "Android",
          "truncated.txt",
          undefined,
          1,
          undefined,
          [],
          "groq",
        ),
        (error) => {
          assert.ok(error instanceof OutputTruncatedError);
          assert.equal(getTokenUsage(error)?.totalTokens, 700);
          assert.equal(getTokenUsage(error)?.requests, 1);
          return true;
        },
      );
      assert.equal(calls.length, 1);
    },
    () => answer("length"),
  );
});

test("identical concurrent requests reuse validated output; account, model and source changes invalidate cache", async () => {
  await mocked(async (calls) => {
    const run = (text = "Android", model = "openai/gpt-oss-120b") =>
      generateDynamicPrototype(
        text,
        "cache.txt",
        model,
        1,
        undefined,
        [],
        "groq",
        "builtin",
        undefined,
        false,
        true,
      );
    const results = await Promise.all([run(), run()]);
    assert.equal(calls.length, 1);
    assert.equal(
      results.reduce(
        (sum, r) =>
          sum + (r.status === "ok" ? r.prototype.tokenUsage!.requests : 0),
        0,
      ),
      1,
    );
    assert.equal(
      results.reduce(
        (sum, r) =>
          sum + (r.status === "ok" ? r.prototype.tokenUsage!.cacheHits : 0),
        0,
      ),
      1,
    );
    if (results[0].status === "ok")
      results[0].prototype.document!.project_title = "MUTATED";
    const cached = await run();
    if (cached.status === "ok")
      assert.notEqual(cached.prototype.document!.project_title, "MUTATED");
    await run("Android diubah");
    assert.equal(calls.length, 2);
    process.env.GROQ_API_KEY = "another-account";
    await run();
    assert.equal(calls.length, 3);
    await run("Android", "qwen/qwen3.8-27b");
    assert.equal(calls.length, 4);
    assert.equal(calls.at(-1).reasoning_effort, "none");
  });
});

test("source chunk boundaries never generate a duplicate overlap-only audit", () => {
  for (const size of [6000, 12000]) {
    assert.equal(sourceChunks("x".repeat(size), size).length, 1);
    assert.equal(sourceChunks("x".repeat(size - 1), size).length, 1);
    assert.equal(sourceChunks("x".repeat(size + 1), size).length, 2);
    assert.equal(
      sourceChunks("x".repeat(size) + "TAIL", size)
        .at(-1)
        ?.endsWith("TAIL"),
      true,
    );
  }
});

test("compact re-audit restores immutable source evidence and rejects missing inventory IDs", async () => {
  const source = "Formulir registrasi Android";
  const first = await auditDocument(source, mobileDocument, async () => ({
    assessed_aspects: ASPECTS,
    requirements: [
      {
        id: "r",
        aspect: "fields",
        requirement: "Formulir registrasi",
        source_quote: "Formulir registrasi",
        status: "missing",
        target_ids: [],
      },
    ],
  }));
  const check = (id: string) =>
    auditDocument(
      source,
      mobileDocument,
      async () => ({
        assessed_aspects: ASPECTS,
        requirements: [
          { id, status: "covered", target_ids: [mobileDocument.screens[0].id] },
        ],
      }),
      first,
    );
  const second = await check(first.requirements[0].id);
  assert.equal(second.status, "passed");
  assert.equal(
    second.requirements[0].source_quote,
    first.requirements[0].source_quote,
  );
  assert.equal(second.requirements[0].aspect, first.requirements[0].aspect);
  await assert.rejects(check("unknown-id"), DocumentCoverageError);
});

test("compact UX guidance retains traceable rules within a smaller instruction budget", () => {
  const source =
    "Aplikasi Android untuk registrasi, OTP, navigasi dan pencarian";
  const full = buildUiUxGuidance(source);
  const compact = buildUiUxGuidance(source, { compact: true });
  assert.ok(compact.context.length <= 1600);
  assert.ok(compact.context.length < full.context.length);
  assert.ok(
    compact.info.ruleIds.length > 0 && compact.info.ruleIds.length <= 4,
  );
  for (const id of compact.info.ruleIds)
    assert.ok(compact.context.includes(id));
});
