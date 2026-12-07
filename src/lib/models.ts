export type AiProvider = "groq" | "openrouter";
export const PROVIDER_LABELS: Record<AiProvider, string> = {
  groq: "Groq",
  openrouter: "OpenRouter",
};
export function isAiProvider(value: unknown): value is AiProvider {
  return value === "groq" || value === "openrouter";
}
export interface ModelOption {
  id: string;
  provider: AiProvider;
  label: string;
  description: string;
  supportsVision?: boolean;
  costTier?: "free" | "paid";
}
export const AVAILABLE_MODELS: ModelOption[] = [
  {
    id: "openai/gpt-oss-120b",
    provider: "groq",
    label: "Groq • GPT-OSS 120B",
    description: "Ekstraksi dokumen kompleks",
  },
  {
    id: "qwen/qwen3.8-27b",
    provider: "groq",
    label: "Groq • Qwen 3.8 27B",
    description: "Teks dan wireframe",
    supportsVision: true,
  },
  {
    id: "openai/gpt-oss-20b",
    provider: "groq",
    label: "Groq • GPT-OSS 20B",
    description: "Ekstraksi teks",
  },
  {
    id: "openrouter/free",
    provider: "openrouter",
    label: "OpenRouter • Gratis (otomatis)",
    description: "Model gratis otomatis untuk teks, wireframe, dan JSON Schema",
    supportsVision: true,
    costTier: "free",
  },
  {
    id: "nvidia/nemotron-3.5-super-vl:free",
    provider: "openrouter",
    label: "OpenRouter • Nemotron 3.5 Super VL (gratis)",
    description: "Alternatif gratis untuk teks dan wireframe",
    supportsVision: true,
    costTier: "free",
  },
  {
    id: "deepseek/deepseek-v4.1-flash-1017",
    provider: "openrouter",
    label: "OpenRouter • DeepSeek V4.1 Flash 1017 (berbayar)",
    description:
      "Teks, wireframe, dan JSON Schema; dipakai jika dipilih langsung",
    supportsVision: true,
    costTier: "paid",
  },
];
export type AiModelId = string;
export type GroqModelId = string;
