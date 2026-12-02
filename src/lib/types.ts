export type DesignSystemComponentId =
  | "ds-button"
  | "ds-badge"
  | "ds-card"
  | "ds-input"
  | "ds-data-table"
  | "ds-alert"
  | "ds-modal"
  | "ds-tabs"
  | "ds-page-header";

export interface DocumentReadMetrics {
  totalChars: number;
  totalWords: number;
  pageCount: number;
  charsReadByModel: number;
  coveragePercent: number;
  chunksProcessed: number;
  readMode: "full-context" | "two-stage-deep-read" | "chunked-synthesis" | "local-fallback";
  extractedContext?: {
    businessGoal: string;
    actors: string[];
    keyRequirements: string[];
  };
}

export interface TokenLimitEvent {
  provider: "groq";
  modelId: string;
  statusCode?: number;
  reason: string;
}

export interface TokenLimitInfo {
  hit: boolean;
  events: TokenLimitEvent[];
}

export interface GeneratedPrototype {
  projectTitle: string;
  sourceFileName: string;
  generatedBy: "groq";
  modelUsed?: string;
  detectedFlowType: string;
  summary: string;
  screensList: string[];
  usedComponents: DesignSystemComponentId[];
  tsxCode: string;
  documentMetrics?: DocumentReadMetrics;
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
