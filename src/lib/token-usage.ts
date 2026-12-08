import { AsyncLocalStorage } from "node:async_hooks";
import type { CodegenResult, TokenUsageInfo, TokenUsageStage } from "./types";
import type { RequestStage } from "./provider-error";

const storage = new AsyncLocalStorage<TokenUsageStage[]>();
function row(stage: RequestStage) {
  const rows = storage.getStore();
  if (!rows) return;
  let item = rows.find((r) => r.stage === stage);
  if (!item) {
    item = {
      stage,
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      reasoningTokens: 0,
      cacheHits: 0,
      unreportedRequests: 0,
    };
    rows.push(item);
  }
  return item;
}
export function recordRequest(stage: RequestStage) {
  const r = row(stage);
  if (r) {
    r.requests++;
    r.unreportedRequests++;
  }
}
export function recordCacheHit(stage: RequestStage) {
  const r = row(stage);
  if (r) r.cacheHits++;
}
export function recordUsage(stage: RequestStage, usage: unknown) {
  const data = usage as Record<string, any> | undefined;
  const r = row(stage);
  if (
    !r ||
    !data ||
    !Number.isFinite(data.prompt_tokens) ||
    !Number.isFinite(data.completion_tokens) ||
    data.prompt_tokens < 0 ||
    data.completion_tokens < 0
  )
    return;
  r.inputTokens += data.prompt_tokens;
  r.outputTokens += data.completion_tokens;
  r.unreportedRequests--;
  const reasoning = data.completion_tokens_details?.reasoning_tokens;
  if (Number.isFinite(reasoning) && reasoning >= 0)
    r.reasoningTokens += reasoning;
}
function snapshot(): TokenUsageInfo {
  const stages = structuredClone(storage.getStore() || []);
  const totals = stages.reduce(
    (sum, r) => ({
      requests: sum.requests + r.requests,
      inputTokens: sum.inputTokens + r.inputTokens,
      outputTokens: sum.outputTokens + r.outputTokens,
      reasoningTokens: sum.reasoningTokens + r.reasoningTokens,
      cacheHits: sum.cacheHits + r.cacheHits,
      unreportedRequests: sum.unreportedRequests + r.unreportedRequests,
    }),
    {
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      reasoningTokens: 0,
      cacheHits: 0,
      unreportedRequests: 0,
    },
  );
  return {
    ...totals,
    totalTokens: totals.inputTokens + totals.outputTokens,
    stages,
  };
}
export function currentTokenUsage(): TokenUsageInfo {
  return snapshot();
}
export function getTokenUsage(error: unknown): TokenUsageInfo | undefined {
  return (error as { tokenUsage?: TokenUsageInfo } | null)?.tokenUsage;
}
export function trackGeneration(
  work: () => Promise<CodegenResult>,
): Promise<CodegenResult> {
  return storage.run([], async () => {
    try {
      const result = await work();
      if (result.status === "ok") result.prototype.tokenUsage = snapshot();
      else result.tokenLimit.tokenUsage = snapshot();
      return result;
    } catch (error) {
      if (error instanceof Error)
        Object.assign(error, { tokenUsage: snapshot() });
      throw error;
    }
  });
}
