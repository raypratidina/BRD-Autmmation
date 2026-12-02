export interface ModelOption {
  id: string;
  provider: "groq";
  label: string;
  description: string;
}

export const AVAILABLE_MODELS: ModelOption[] = [
  {
    id: "openai/gpt-oss-120b",
    provider: "groq",
    label: "Groq • GPT-OSS 120B",
    description: "Paling akurat untuk Design Page kompleks",
  },
  {
    id: "qwen/qwen3.8-27b",
    provider: "groq",
    label: "Groq • Qwen 3.8 27B",
    description: "Cepat untuk BRD ringkas (limit 1k output)",
  },
  {
    id: "openai/gpt-oss-20b",
    provider: "groq",
    label: "Groq • GPT-OSS 20B",
    description: "Ringan & hemat token",
  },
];

export type AiModelId = string;
export type GroqModelId = string;
