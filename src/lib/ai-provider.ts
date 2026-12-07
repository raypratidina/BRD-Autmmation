import {
  AVAILABLE_MODELS,
  isAiProvider,
  PROVIDER_LABELS,
  type AiProvider,
} from "./models";
const CONFIG = {
  groq: {
    keyEnv: "GROQ_API_KEY",
    modelEnv: "GROQ_MODEL",
    visionEnv: "GROQ_VISION_MODEL",
    baseUrl: "https://api.groq.com/openai/v1",
    verifyUrl: "https://api.groq.com/openai/v1/models",
  },
  openrouter: {
    keyEnv: "OPENROUTER_API_KEY",
    modelEnv: "OPENROUTER_MODEL",
    visionEnv: "OPENROUTER_VISION_MODEL",
    baseUrl: "https://openrouter.ai/api/v1",
    verifyUrl: "https://openrouter.ai/api/v1/key",
  },
} as const;
export function getActiveProvider(): AiProvider {
  return isAiProvider(process.env.AI_PROVIDER)
    ? process.env.AI_PROVIDER
    : process.env.OPENROUTER_API_KEY?.trim() &&
        !process.env.GROQ_API_KEY?.trim()
      ? "openrouter"
      : "groq";
}
export function getProviderConfig(provider: AiProvider = getActiveProvider()) {
  return {
    ...CONFIG[provider],
    provider,
    label: PROVIDER_LABELS[provider],
    apiKey: process.env[CONFIG[provider].keyEnv]?.trim() || "",
  };
}
export function resolveProviderModel(
  provider: AiProvider,
  requested?: string,
): string {
  const options = AVAILABLE_MODELS.filter((m) => m.provider === provider);
  const envModel = process.env[CONFIG[provider].modelEnv]?.trim();
  return (
    options.find((m) => m.id === requested)?.id ||
    options.find((m) => m.id === envModel)?.id ||
    options[0].id
  );
}
export async function verifyProviderKey(
  provider: AiProvider,
  apiKey: string,
): Promise<boolean> {
  const response = await fetch(CONFIG[provider].verifyUrl, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) return false;
  if (provider === "openrouter") {
    const body = await response.json();
    return Boolean(body?.data && !body.error);
  }
  return true;
}

/** Paid models are eligible only as the chosen primary, never as automatic fallback. */
export function getProviderCandidates(
  provider: AiProvider,
  requested?: string,
  disabledModels: string[] = [],
): string[] {
  const primary = resolveProviderModel(provider, requested);
  return Array.from(
    new Set([
      primary,
      ...AVAILABLE_MODELS.filter(
        (model) => model.provider === provider && model.costTier !== "paid",
      ).map((model) => model.id),
    ]),
  ).filter((id) => !disabledModels.includes(id));
}
