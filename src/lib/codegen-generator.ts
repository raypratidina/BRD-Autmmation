import { NO_READABLE_TEXT, stripImageContent } from "./engine/text-only";
import { getModelSettings } from "./model-settings";
import type { AiProvider } from "./models";
import {
  getActiveProvider,
  getProviderConfig,
  resolveProviderModel,
  getProviderCandidates,
} from "./ai-provider";
import { BRD_JSON_SCHEMA, EXTRACTOR_SYSTEM_PROMPT } from "./engine/prompt";
import { normalizeDocument } from "./engine/normalize";
import { buildUiUxGuidance } from "./engine/ui-ux-pro-max";
import { validateBrdDocument } from "./engine/validate";
import {
  auditDocument,
  COVERAGE_PROMPT,
  COVERAGE_SCHEMA,
  REAUDIT_SCHEMA,
  DocumentCoverageError,
} from "./engine/document-coverage";
import type { BrdDocument } from "./engine/types";
import type {
  CodegenResult,
  DesignGuidanceInfo,
  DocumentReadMetrics,
  GeneratedPrototype,
  GenerationProgressEvent,
  TokenLimitEvent,
} from "./types";
import {
  ProviderError,
  providerError,
  limitResult,
  type RequestStage,
} from "./provider-error";
import { cacheKey, reuseValidated } from "./generation-cache";
import {
  recordCacheHit,
  recordRequest,
  recordUsage,
  trackGeneration,
} from "./token-usage";
export class OutputTruncatedError extends Error {}
export type ProgressCallback = (event: GenerationProgressEvent) => void;
const STRICT_MODELS = new Set([
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "qwen/qwen3.8-27b",
]);
export function resolveGroqModel(requested?: string): string {
  return resolveProviderModel("groq", requested);
}

async function complete(
  apiKey: string,
  body: Record<string, unknown>,
  provider: AiProvider = getActiveProvider(),
  stage: RequestStage = "generate",
  onProgress?: ProgressCallback,
): Promise<string> {
  const config = getProviderConfig(provider);
  if (
    !Array.isArray(body.messages) ||
    body.messages.some((message) => typeof message?.content !== "string")
  )
    throw new Error("Mode teks saja tidak menerima pesan multimodal.");
  const requestBody: Record<string, unknown> = {
    ...body,
    messages: body.messages.map((message) => ({
      ...message,
      content:
        message.role === "user"
          ? stripImageContent(message.content)
          : message.content,
    })),
  };
  if (provider === "openrouter") {
    if ("max_completion_tokens" in requestBody) {
      requestBody.max_tokens = requestBody.max_completion_tokens;
      delete requestBody.max_completion_tokens;
    }
    if (requestBody.response_format)
      requestBody.provider = { require_parameters: true };
  }
  // Free-tier requests use a smaller output budget. Never truncate source text.
  if (
    provider === "groq" &&
    typeof requestBody.max_completion_tokens === "number"
  )
    requestBody.max_completion_tokens = Math.min(
      requestBody.max_completion_tokens,
      4096,
    );
  if (provider === "groq") {
    if (String(body.model).startsWith("openai/gpt-oss-"))
      requestBody.reasoning_effort = "low";
    else if (body.model === "qwen/qwen3.8-27b")
      requestBody.reasoning_effort = "none";
  }
  let response: Response;
  let previous: ProviderError | undefined;
  for (let attempt = 0; ; attempt++) {
    recordRequest(stage);
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(60000),
    });
    if (response.ok) break;
    const failure = await response
      .clone()
      .json()
      .catch(() => null);
    recordUsage(stage, failure?.usage);
    const error = await providerError(
      response,
      provider,
      String(body.model),
      stage,
    );
    if (previous) error.events = [...previous.events, ...error.events];
    if (attempt === 0 && error.retryable) {
      previous = error;
      onProgress?.({
        stage:
          stage === "validate"
            ? "guardrail"
            : stage === "prepare"
              ? "prepare"
              : "generate",
        percent: stage === "validate" ? 80 : 58,
        label: "Menunggu batas sementara provider",
        detail: `${error.message} Sistem mencoba ulang satu kali.`,
        status: "warning",
      });
      await new Promise((resolve) =>
        setTimeout(resolve, error.retryAfterSeconds! * 1000),
      );
      continue;
    }
    throw error;
  }
  const json = await response.json();
  recordUsage(stage, json?.usage);
  if (json?.choices?.[0]?.finish_reason === "length")
    throw new OutputTruncatedError(
      "Output AI terpotong pada batas token. Sistem menghentikan pengulangan ke model lain agar token tidak terpakai berulang. Bagi kebutuhan menjadi lingkup yang lebih kecil atau pilih model lain.",
    );
  const content = json?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim())
    throw new Error("AI mengembalikan respons kosong.");
  return content.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}
function parseJson(raw: string): unknown {
  return JSON.parse(
    raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""),
  );
}

async function completeUsingCandidates(
  key: string,
  body: Record<string, unknown>,
  provider: AiProvider,
  stage: RequestStage,
  onProgress?: ProgressCallback,
): Promise<string> {
  const { disabledModels } = await getModelSettings();
  const candidates = getProviderCandidates(
    provider,
    String(body.model),
    disabledModels,
  );
  const events: TokenLimitEvent[] = [];
  let lastError: unknown;
  for (const model of candidates) {
    try {
      return await complete(
        key,
        { ...body, model },
        provider,
        stage,
        onProgress,
      );
    } catch (error) {
      if (error instanceof OutputTruncatedError) throw error;
      lastError = error;
      if (error instanceof ProviderError) {
        events.push(...error.events);
        if ([401, 403, 402].includes(error.status) || error.requestTooLarge)
          throw error;
      }
    }
  }
  if (lastError instanceof ProviderError) lastError.events = events;
  throw (
    lastError || new Error("Aktifkan minimal satu model AI melalui Pengaturan.")
  );
}

function prepareText(
  text: string,
  onProgress?: ProgressCallback,
): { text: string; chunks: number } {
  const compact = text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, "\n\n");
  onProgress?.({
    stage: "prepare",
    percent: 39,
    label: "Menyiapkan teks secara lokal",
    detail:
      "Meratakan spasi kosong tanpa membuang kebutuhan. Tidak ada panggilan AI untuk ringkasan.",
    status: "done",
  });
  return { text: compact, chunks: 1 };
}
export function exportPrototypeTsx(document: BrdDocument): string {
  return `"use client";\nimport { PrototypeCanvas } from "@/components/prototype/PrototypeCanvas";\nimport type { BrdDocument } from "@/lib/engine/types";\n\nconst document: BrdDocument = ${JSON.stringify(document, null, 2)};\n\nexport default function GeneratedPrototype() {\n  return <PrototypeCanvas document={document} />;\n}\n`;
}
function makePrototype(
  document: BrdDocument,
  fileName: string,
  model: string,
  metrics?: DocumentReadMetrics,
  provider: AiProvider = getActiveProvider(),
  guidance?: DesignGuidanceInfo,
): GeneratedPrototype {
  return {
    projectTitle: document.project_title,
    sourceFileName: fileName,
    generatedBy: provider,
    modelUsed: model,
    detectedFlowType: document.layout_pattern,
    summary: document.summary,
    screensList: document.screens.map((s) => s.title),
    usedComponents: ["ds-card", "ds-input", "ds-button"],
    tsxCode: exportPrototypeTsx(document),
    document,
    project_metadata: document.project_metadata,
    layout_pattern: document.layout_pattern,
    documentMetrics: metrics,
    designGuidance: guidance,
    tokenLimit: { hit: false, events: [] },
  };
}
async function extractDocumentUncached(
  text: string,
  fileName: string,
  requested: string | undefined,
  onProgress?: ProgressCallback,
  provider: AiProvider = getActiveProvider(),
  stage: RequestStage = "generate",
): Promise<{
  document: BrdDocument;
  model: string;
  events: TokenLimitEvent[];
  guidance: DesignGuidanceInfo;
}> {
  const config = getProviderConfig(provider);
  const key = config.apiKey;
  if (!key)
    throw new Error(
      `${config.keyEnv} belum dipasang. Buka Pengaturan → API Key.`,
    );
  const { disabledModels } = await getModelSettings();
  const candidates = getProviderCandidates(provider, requested, disabledModels);
  if (!candidates.length)
    throw new Error("Aktifkan minimal satu model AI melalui Pengaturan.");
  const events: TokenLimitEvent[] = [];
  const guidance = buildUiUxGuidance(text, { compact: provider === "groq" });
  let lastError: unknown;
  for (const [index, model] of candidates.entries()) {
    try {
      onProgress?.({
        stage: "generate",
        percent: 55 + index * 6,
        label: "Mengekstrak metadata perangkat dan layar",
        detail: `Model ${model} menyusun JSON dengan panduan UI UX Pro Max (${guidance.info.ruleIds.length} rekomendasi).`,
        status: "active",
      });
      const raw = await complete(
        key,
        {
          model,
          temperature: 0.15,
          max_completion_tokens: 12000,
          response_format:
            provider === "openrouter" || STRICT_MODELS.has(model)
              ? {
                  type: "json_schema",
                  json_schema: {
                    name: "brd_ui_document",
                    strict: true,
                    schema: BRD_JSON_SCHEMA,
                  },
                }
              : { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `${EXTRACTOR_SYSTEM_PROMPT}\nGunakan JSON ringkas, deskripsi singkat, dan jangan mengulang teks sumber.\n\n${guidance.context}${provider === "openrouter" || STRICT_MODELS.has(model) ? "" : "\nJSON Schema:\n" + JSON.stringify(BRD_JSON_SCHEMA)}`,
            },
            { role: "user", content: `File: ${fileName}\n\n${text}` },
          ],
        },
        provider,
        stage,
        onProgress,
      );
      const parsed = parseJson(raw);
      validateBrdDocument(parsed);
      const document = normalizeDocument(parsed, text);
      validateBrdDocument(document);
      return { document, model, events, guidance: guidance.info };
    } catch (error) {
      if (error instanceof OutputTruncatedError) throw error;
      lastError = error;
      if (error instanceof ProviderError) {
        events.push(...error.events);
        if ([401, 403, 402].includes(error.status) || error.requestTooLarge)
          throw error;
      }
      if (index < candidates.length - 1)
        onProgress?.({
          stage: "generate",
          percent: 60,
          label: "Mencoba model berikutnya",
          detail:
            error instanceof Error ? error.message : "Respons AI tidak valid.",
          status: "warning",
        });
    }
  }
  if (lastError instanceof ProviderError) lastError.events = events;
  throw lastError instanceof Error
    ? lastError
    : new Error("Tidak berhasil mengekstrak JSON BRD.");
}
async function extractDocument(
  text: string,
  fileName: string,
  requested: string | undefined,
  onProgress?: ProgressCallback,
  provider: AiProvider = getActiveProvider(),
  stage: RequestStage = "generate",
  reuseCache = false,
): ReturnType<typeof extractDocumentUncached> {
  const create = () =>
    extractDocumentUncached(
      text,
      fileName,
      requested,
      onProgress,
      provider,
      stage,
    );
  if (!reuseCache) return create();
  const { disabledModels } = await getModelSettings();
  const scope = cacheKey(
    "extract-v2",
    getProviderConfig(provider).apiKey,
    provider,
    getProviderCandidates(provider, requested, disabledModels),
    EXTRACTOR_SYSTEM_PROMPT,
    BRD_JSON_SCHEMA,
    buildUiUxGuidance(text, { compact: provider === "groq" }),
    stage,
    text,
    fileName,
  );
  let hit = false;
  const result = await reuseValidated(scope, create, () => {
    hit = true;
    recordCacheHit(stage);
    onProgress?.({
      stage: "generate",
      percent: 70,
      label: "Memakai rancangan tersimpan sementara",
      detail:
        "Teks, model, akun, dan konfigurasi sama; tahap ini tidak mengirim permintaan AI baru.",
      status: "done",
    });
  });
  if (hit) result.events = [];
  return result;
}

export function generateDynamicPrototype(
  ...args: Parameters<typeof generateDynamicPrototypeCore>
): Promise<CodegenResult> {
  return trackGeneration(() => generateDynamicPrototypeCore(...args));
}
async function generateDynamicPrototypeCore(
  text: string,
  fileName: string,
  model?: string,
  pageCount = 1,
  onProgress?: ProgressCallback,
  warnings: string[] = [],
  provider: AiProvider = getActiveProvider(),
  parser: "docling" | "builtin" = "builtin",
  parserVersion?: string,
  validateUpload = false,
  reuseCache = false,
): Promise<CodegenResult> {
  text = stripImageContent(text);
  if (!text.trim()) throw new Error(NO_READABLE_TEXT);
  const config = getProviderConfig(provider);
  const key = config.apiKey;
  if (!key)
    throw new Error(
      `${config.keyEnv} belum dipasang. Buka Pengaturan → API Key.`,
    );
  try {
    const { disabledModels } = await getModelSettings();
    const preparationModel = getProviderCandidates(
      provider,
      model,
      disabledModels,
    )[0];
    if (!preparationModel)
      throw new Error("Aktifkan minimal satu model AI melalui Pengaturan.");
    const prepared = prepareText(text, onProgress);
    const context = prepared.text;
    let result = await extractDocument(
      context,
      fileName,
      model,
      onProgress,
      provider,
      "generate",
      reuseCache,
    );
    let documentValidation;
    if (validateUpload) {
      const auditScope = reuseCache
        ? cacheKey(
            "audit-v2",
            key,
            provider,
            getProviderCandidates(provider, result.model, disabledModels),
            COVERAGE_PROMPT,
            COVERAGE_SCHEMA,
            REAUDIT_SCHEMA,
          )
        : undefined;
      const audit = (
        source: string,
        document: BrdDocument,
        fixed?: import("./engine/document-coverage").CoverageRequirement[],
      ) =>
        completeUsingCandidates(
          key,
          {
            model: result.model,
            temperature: 0,
            max_completion_tokens: 12000,
            response_format: {
              type: "json_schema",
              json_schema: {
                name: "brd_document_coverage",
                strict: true,
                schema: fixed ? REAUDIT_SCHEMA : COVERAGE_SCHEMA,
              },
            },
            messages: [
              {
                role: "system",
                content:
                  COVERAGE_PROMPT +
                  "\nGunakan JSON ringkas dan kutipan sesingkat mungkin yang tetap membuktikan kebutuhan.",
              },
              {
                role: "user",
                content: JSON.stringify({
                  source_text: source,
                  draft: document,
                  fixed_inventory: fixed || null,
                }),
              },
            ],
          },
          provider,
          "validate",
          onProgress,
        ).then((raw) => {
          try {
            return parseJson(raw);
          } catch {
            throw new DocumentCoverageError();
          }
        });
      onProgress?.({
        stage: "guardrail",
        percent: 78,
        label: "Memvalidasi kelengkapan kebutuhan dokumen",
        detail:
          "Membandingkan teks asli hasil ekstraksi dengan rancangan sebelum ditampilkan.",
        status: "active",
      });
      documentValidation = await auditDocument(
        text,
        result.document,
        audit,
        undefined,
        provider === "groq" ? 6000 : 12000,
        auditScope,
      );
      if (documentValidation.status !== "passed") {
        const missing = documentValidation.requirements.filter(
          (r) => r.status !== "covered",
        );
        onProgress?.({
          stage: "guardrail",
          percent: 84,
          label: "Melengkapi kebutuhan yang belum terpenuhi",
          detail: `${missing.length} kebutuhan diperbaiki, lalu inventaris yang sama diperiksa kembali.`,
          status: "warning",
        });
        const originalEvents = result.events;
        result = await extractDocument(
          `${context}\n\nRancangan sebelumnya:\n${JSON.stringify(result.document)}\nLengkapi kebutuhan berikut berdasarkan sumber, tanpa membuang kebutuhan yang sudah ada:\n${JSON.stringify(missing)}`,
          fileName,
          result.model,
          undefined,
          provider,
          "repair",
          reuseCache,
        );
        result.events = [...originalEvents, ...result.events];
        documentValidation = await auditDocument(
          text,
          result.document,
          audit,
          documentValidation,
          provider === "groq" ? 6000 : 12000,
          auditScope,
        );
      }
      if (documentValidation.status !== "passed")
        throw new DocumentCoverageError(
          documentValidation,
          `Pratinjau ditahan. Kebutuhan belum lengkap: ${documentValidation.requirements
            .filter((r) => r.status !== "covered")
            .map((r) => r.requirement)
            .join("; ")}`,
        );
    }
    const prototype = makePrototype(
      result.document,
      fileName,
      result.model,
      {
        totalChars: text.length,
        totalWords: text.trim() ? text.trim().split(/\s+/).length : 0,
        pageCount,
        charsReadByModel: text.length,
        coveragePercent: 100,
        chunksProcessed: prepared.chunks,
        readMode: prepared.chunks > 1 ? "chunked-synthesis" : "full-context",
        readSource: "text_only",
        parser,
        parserVersion,
        warnings,
        extractedContext: {
          businessGoal: result.document.summary,
          actors: [],
          keyRequirements: result.document.screens.map((s) => s.title),
        },
      },
      provider,
      result.guidance,
    );
    prototype.documentValidation = documentValidation;
    prototype.tokenLimit = {
      hit: result.events.some((event) =>
        [429, 413].includes(event.statusCode || 0),
      ),
      events: result.events.filter((event) =>
        [429, 413].includes(event.statusCode || 0),
      ),
    };
    onProgress?.({
      stage: "guardrail",
      percent: 94,
      label: "Schema dan canvas siap",
      detail: `${result.document.project_metadata.device_target} · ${result.document.project_metadata.viewport_width}px · teks saja`,
      status: "done",
    });
    return { status: "ok", prototype };
  } catch (error) {
    if (error instanceof ProviderError && [429, 413].includes(error.status))
      return limitResult(error);
    throw error;
  }
}
export function iterateDynamicPrototype(
  ...args: Parameters<typeof iterateDynamicPrototypeCore>
): Promise<CodegenResult> {
  return trackGeneration(() => iterateDynamicPrototypeCore(...args));
}
async function iterateDynamicPrototypeCore(
  current: GeneratedPrototype,
  instruction: string,
  model?: string,
  onProgress?: ProgressCallback,
  provider: AiProvider = current.generatedBy || getActiveProvider(),
  reuseCache = false,
): Promise<CodegenResult> {
  instruction = stripImageContent(instruction);
  if (!instruction.trim())
    throw new Error("Instruksi revisi harus berisi teks.");
  try {
    const base =
      current.document ||
      normalizeDocument({
        project_title: current.projectTitle,
        summary: current.summary,
        project_metadata: current.project_metadata,
        screens: current.screensList.map((title, i) => ({
          id: `screen-${i}`,
          title,
          components: [],
        })),
      });
    const result = await extractDocument(
      `Revisi prototype berikut sesuai instruksi. Pertahankan perangkat, navigasi, layar, data dan field kecuali secara eksplisit diminta berubah.\nPrototype saat ini:\n${JSON.stringify(base)}\nInstruksi revisi:\n${instruction}`,
      current.sourceFileName,
      model || current.modelUsed,
      onProgress,
      provider,
      "revise",
      reuseCache,
    );
    const prototype = makePrototype(
      result.document,
      current.sourceFileName,
      result.model,
      current.documentMetrics,
      provider,
      result.guidance,
    );
    prototype.tokenLimit = {
      hit: result.events.some((event) =>
        [429, 413].includes(event.statusCode || 0),
      ),
      events: result.events.filter((event) =>
        [429, 413].includes(event.statusCode || 0),
      ),
    };
    return { status: "ok", prototype };
  } catch (error) {
    if (error instanceof ProviderError && [429, 413].includes(error.status))
      return limitResult(error);
    throw error;
  }
}
