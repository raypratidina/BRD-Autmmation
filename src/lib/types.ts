import type { AiProvider } from "./models";
import type {
  BrdDocument,
  ProjectMetadata,
  LayoutPattern,
} from "./engine/types";
export type DesignSystemComponentId =
  | "ds-navbar"
  | "ds-sidebar"
  | "ds-breadcrumb"
  | "ds-pagination"
  | "ds-progress"
  | "ds-button"
  | "ds-badge"
  | "ds-card"
  | "ds-input"
  | "ds-data-table"
  | "ds-alert"
  | "ds-modal"
  | "ds-tabs"
  | "ds-page-header";

export type GenerationStageId =
  "parse" | "prepare" | "generate" | "guardrail" | "render";

export interface GenerationProgressEvent {
  preview?: GeneratedPrototype;
  work?: { phase: "generation" | "audit"; completed: number; total: number };
  wait?: { reason: "token_budget" | "provider_retry"; until: number };
  stage: GenerationStageId;
  percent: number;
  label: string;
  detail?: string;
  status?: "active" | "done" | "warning" | "error";
  timestamp?: number;
}

export interface DocumentReadMetrics {
  totalChars: number;
  totalWords: number;
  pageCount: number;
  charsReadByModel: number;
  coveragePercent: number;
  chunksProcessed: number;
  readMode:
    | "full-context"
    | "two-stage-deep-read"
    | "chunked-synthesis"
    | "chunked-generation"
    | "local-fallback";
  readSource?: "text_only";
  parser?: "docling" | "builtin";
  parserVersion?: string;
  warnings?: string[];
  extractedContext?: {
    businessGoal: string;
    actors: string[];
    keyRequirements: string[];
  };
}

export interface TokenLimitEvent {
  provider: AiProvider;
  modelId: string;
  statusCode?: number;
  reason: string;
  stage?: "prepare" | "generate" | "validate" | "repair" | "revise";
}

export interface TokenLimitInfo {
  hit: boolean;
  events: TokenLimitEvent[];
  retryAfterSeconds?: number;
  tokenUsage?: TokenUsageInfo;
}

export interface TokenUsageStage {
  stage: "prepare" | "generate" | "validate" | "repair" | "revise";
  requests: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cacheHits: number;
  unreportedRequests: number;
}
export interface TokenUsageInfo extends Omit<TokenUsageStage, "stage"> {
  totalTokens: number;
  stages: TokenUsageStage[];
}

export interface DesignGuidanceInfo {
  skill: "ui-ux-pro-max";
  snapshotDate: string;
  datasetSha256: string;
  ruleIds: string[];
  matchedRules: number;
}

export interface GeneratedPrototype {
  tokenUsage?: TokenUsageInfo;
  documentValidation?: import("./engine/document-coverage").DocumentCoverage;
  document?: BrdDocument;
  project_metadata?: ProjectMetadata;
  layout_pattern?: LayoutPattern;
  projectTitle: string;
  sourceFileName: string;
  generatedBy: AiProvider;
  modelUsed?: string;
  detectedFlowType: string;
  summary: string;
  screensList: string[];
  usedComponents: DesignSystemComponentId[];
  tsxCode: string;
  documentMetrics?: DocumentReadMetrics;
  designGuidance?: DesignGuidanceInfo;
  tokenLimit?: TokenLimitInfo;
}

export type CodegenResult =
  | {
      status: "ok";
      prototype: GeneratedPrototype;
    }
  | {
      status: "token_limit";
      error: string;
      tokenLimit: TokenLimitInfo;
    };

export interface GuardrailReport {
  passed: boolean;
  checkedImports: number;
  violations: string[];
}
