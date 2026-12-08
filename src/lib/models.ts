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
  costTier?: "free" | "paid";
}
export const AVAILABLE_MODELS: ModelOption[] = [
  {
    id: "openai/gpt-oss-120b",
    provider: "groq",
    label: "Groq • GPT-OSS 120B (gratis)",
    description: "Ekstraksi dokumen kompleks · kuota gratis Groq",
    costTier: "free",
  },
  {
    id: "qwen/qwen3.8-27b",
    provider: "groq",
    label: "Groq • Qwen 3.8 27B (gratis)",
    description: "Ekstraksi teks dokumen · kuota gratis Groq",
    costTier: "free",
  },
  {
    id: "openai/gpt-oss-20b",
    provider: "groq",
    label: "Groq • GPT-OSS 20B (gratis)",
    description: "Ekstraksi teks · kuota gratis Groq",
    costTier: "free",
  },
  {
    id: "openrouter/free",
    provider: "openrouter",
    label: "OpenRouter • Gratis (otomatis)",
    description: "Model gratis otomatis untuk teks dan JSON Schema",
    costTier: "free",
  },
  {
    id: "nvidia/nemotron-3.5-super-vl:free",
    provider: "openrouter",
    label: "OpenRouter • Nemotron 3.5 Super VL (gratis)",
    description: "Alternatif gratis untuk teks dokumen",
    costTier: "free",
  },
  {
    id: "deepseek/deepseek-v4.1-flash-1017",
    provider: "openrouter",
    label: "OpenRouter • DeepSeek V4.1 Flash 1017 (berbayar)",
    description: "Teks dan JSON Schema; dipakai jika dipilih langsung",
    costTier: "paid",
  },
];
export type AiModelId = string;
export type GroqModelId = string;
