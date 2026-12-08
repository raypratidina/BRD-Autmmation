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
  DocumentCoverageError,
  type DocumentCoverage,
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
  currentTokenUsage,
  recordCacheHit,
  recordRequest,
  recordUsage,
  trackGeneration,
} from "./token-usage";
import { budgetRequest, reserveGroq } from "./request-budget";
import { splitSource, mergeDocuments } from "./engine/document-parts";
import {
  AiTimeoutError,
  checkGeneration,
  generationSignal,
  providerDeadline,
} from "./generation-control";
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
  checkGeneration();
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
  const budget = budgetRequest(requestBody, provider, stage);
  Object.assign(requestBody, budget.body);
  const progressStage =
    stage === "validate" || stage === "repair"
      ? "guardrail"
      : stage === "prepare"
        ? "prepare"
        : "generate";
  const progressPercent =
    stage === "validate" ? 78 : stage === "repair" ? 84 : 55;
  if (provider === "groq")
    onProgress?.({
      stage: progressStage,
      percent: progressPercent,
      label: "Mengirim permintaan sesuai anggaran",
      detail: `Estimasi input dan jatah output: ${budget.reserved} token. Jatah output maksimal ${requestBody.max_completion_tokens}; pemakaian aktual mengikuti respons provider.`,
      status: "active",
    });
  let settle: (actual?: number) => void = () => {};
  let response: Response;
  let json: any;
  let previous: ProviderError | undefined;
  for (let attempt = 0; ; attempt++) {
    if (provider === "groq")
      settle = await reserveGroq(
        apiKey,
        String(body.model),
        budget.reserved,
        (seconds) =>
          onProgress?.({
            stage: progressStage,
            percent: progressPercent,
            label: "Menunggu anggaran token per menit",
            detail: `Permintaan dikirim bergiliran. Perkiraan jeda hingga ${seconds} detik agar tidak menumpuk pada kuota model.`,
            wait: {
              reason: "token_budget",
              until: Date.now() + seconds * 1000,
            },
            status: "active",
          }),
        generationSignal(),
      );
    onProgress?.({
      stage: progressStage,
      percent: progressPercent,
      label: "Menunggu respons AI",
      detail:
        "Permintaan sedang diproses oleh provider. Waktu respons dapat berbeda untuk setiap bagian.",
      status: "active",
    });
    recordRequest(stage);
    const received = await providerDeadline(
      async (signal) => {
        const response = await fetch(`${config.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(requestBody),
          signal,
        });
        const data = await response.json().catch((error) => {
          if (signal.aborted) throw error;
          return null;
        });
        return { response, data };
      },
      provider,
      stage,
    );
    response = received.response;
    json = received.data;
    if (response.ok) break;
    const failure = json;
    recordUsage(stage, failure?.usage);
    settle(
      failure?.usage?.total_tokens ??
        ([401, 403, 413, 429].includes(response.status) ? 0 : undefined),
    );
    const error = await providerError(
      new Response(JSON.stringify(failure), {
        status: response.status,
        headers: response.headers,
      }),
      provider,
      String(body.model),
      stage,
    );
    if (previous) error.events = [...previous.events, ...error.events];
    if (attempt === 0 && error.retryable && stage !== "repair") {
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
        wait: {
          reason: "provider_retry",
          until: Date.now() + error.retryAfterSeconds! * 1000,
        },
        status: "warning",
      });
      await new Promise((resolve) =>
        setTimeout(resolve, error.retryAfterSeconds! * 1000),
      );
      continue;
    }
    throw error;
  }
  recordUsage(stage, json?.usage);
  settle(
    json?.usage?.total_tokens ??
      (Number.isFinite(json?.usage?.prompt_tokens) &&
      Number.isFinite(json?.usage?.completion_tokens)
        ? json.usage.prompt_tokens + json.usage.completion_tokens
        : undefined),
  );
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
      checkGeneration();
      if (
        error instanceof OutputTruncatedError ||
        error instanceof AiTimeoutError
      )
        throw error;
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
  const available = getProviderCandidates(provider, requested, disabledModels);
  const candidates = stage === "repair" ? available.slice(0, 1) : available;
  if (!candidates.length)
    throw new Error("Aktifkan minimal satu model AI melalui Pengaturan.");
  const events: TokenLimitEvent[] = [];
  const guidance = buildUiUxGuidance(text, { compact: provider === "groq" });
  let lastError: unknown;
  for (const [index, model] of candidates.entries()) {
    try {
      onProgress?.({
        stage: stage === "repair" ? "guardrail" : "generate",
        percent: stage === "repair" ? 84 : 55 + index * 6,
        label:
          stage === "repair"
            ? "Memperbaiki rancangan satu kali"
            : "Mengekstrak metadata perangkat dan layar",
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
      checkGeneration();
      if (
        error instanceof OutputTruncatedError ||
        error instanceof AiTimeoutError
      )
        throw error;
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
    "extract-v3-single-repair",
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

function repairContext(
  document: BrdDocument,
  missing: DocumentCoverage["requirements"],
) {
  const screens = document.screens.map((s) => ({ id: s.id, title: s.title }));
  while (screens.length && JSON.stringify(screens).length > 650) screens.pop();
  const selected: typeof missing = [];
  const make = () =>
    `Lengkapi JSON rancangan hanya untuk kebutuhan pada kutipan sumber berikut. Semua layar/komponen awal dipertahankan oleh penggabungan lokal. Jangan membuat ulang seluruh proyek. Metadata: ${JSON.stringify(document.project_metadata)}\nIndeks layar konteks terbatas: ${JSON.stringify(screens)}\nKebutuhan dan bukti asli: ${JSON.stringify(selected.map((r) => ({ requirement: r.requirement, source_quote: r.source_quote, target_ids: r.target_ids })))}`;
  for (const item of missing) {
    selected.push(item);
    if (make().length > 2400) {
      selected.pop();
      break;
    }
  }
  return { text: make(), selected: selected.length };
}

async function generatePartitionedPrototype(
  text: string,
  fileName: string,
  model: string | undefined,
  pageCount: number,
  onProgress: ProgressCallback | undefined,
  warnings: string[],
  provider: AiProvider,
  parser: "docling" | "builtin",
  parserVersion: string | undefined,
  validateUpload: boolean,
  reuseCache: boolean,
  partSize = 2400,
): Promise<CodegenResult> {
  const sources = splitSource(text, partSize);
  if (sources.length > 64)
    throw new Error(
      "Dokumen membutuhkan lebih dari 64 bagian. Pisahkan per modul agar proses dan kuota dapat dikelola.",
    );
  const parts: {
    source: string;
    result: Awaited<ReturnType<typeof extractDocument>>;
  }[] = [];
  const notes = [...warnings];
  const limitEvents: TokenLimitEvent[] = [];
  // Part callbacks must not jump to a whole-document percentage or earlier stage.
  let generationIndex = 0;
  const scopedProgress =
    (
      phase: "generation" | "audit",
      completed: number,
      total: number,
    ): ProgressCallback =>
    (event) =>
      onProgress?.({
        ...event,
        stage: phase === "generation" ? "generate" : "guardrail",
        percent:
          phase === "generation"
            ? 40 + Math.floor((completed / total) * 30)
            : 72 + Math.floor((completed / total) * 16),
        work: { phase, completed, total },
        status: event.status === "done" ? "active" : event.status,
      });
  const repairProgress: ProgressCallback = (event) =>
    onProgress?.({
      ...event,
      stage: "guardrail",
      percent: 90,
      status: event.status === "done" ? "active" : event.status,
    });
  const read = async (source: string, depth = 0): Promise<void> => {
    const first = parts[0]?.result.document;
    const globalContext = first
      ? JSON.stringify({
          title: first.project_title,
          metadata: first.project_metadata,
        })
      : text.slice(0, 450);
    try {
      const result = await extractDocument(
        `Konteks proyek (bukan fitur tambahan): ${globalContext}\nSusun hanya layar/komponen yang didukung bagian sumber ini; bagian lain digabung secara lokal.\nBagian sumber BRD:\n${source}`,
        fileName,
        model,
        scopedProgress("generation", generationIndex, sources.length),
        provider,
        "generate",
        reuseCache,
      );
      parts.push({ source, result });
    } catch (error) {
      checkGeneration();
      if (
        ((error instanceof ProviderError && error.requestTooLarge) ||
          error instanceof OutputTruncatedError) &&
        source.length > 512 &&
        depth < 4
      ) {
        scopedProgress(
          "generation",
          generationIndex,
          sources.length,
        )({
          stage: "generate",
          percent: 55,
          label: "Mengecilkan bagian yang melebihi anggaran",
          detail:
            "Membagi bagian ini, bukan mengulang permintaan besar yang sama ke semua model.",
          status: "warning",
        });
        for (const smaller of splitSource(
          source,
          Math.max(256, Math.floor(source.length / 2)),
        ))
          await read(smaller, depth + 1);
      } else throw error;
    }
  };
  for (const [i, source] of sources.entries()) {
    generationIndex = i;
    onProgress?.({
      stage: "generate",
      percent: 40 + Math.floor((i / sources.length) * 30),
      work: { phase: "generation", completed: i, total: sources.length },
      label: `Menyusun bagian ${i + 1} dari ${sources.length}`,
      detail:
        "Bagian dikirim bergiliran; hasil digabung lokal tanpa permintaan sintesis AI tambahan.",
      status: "active",
    });
    try {
      await read(source);
      if (onProgress) {
        const draft = mergeDocuments(
          parts.map((p) => p.result.document),
        ).document;
        validateBrdDocument(draft);
        const doneChars = parts.reduce((n, p) => n + p.source.length, 0);
        const preview = makePrototype(
          draft,
          fileName,
          parts[0].result.model,
          {
            totalChars: text.length,
            totalWords: text.trim().split(/\s+/).length,
            pageCount,
            charsReadByModel: doneChars,
            coveragePercent: Math.floor((doneChars / text.length) * 100),
            chunksProcessed: parts.length,
            readMode: "chunked-generation",
            readSource: "text_only",
            parser,
            parserVersion,
            warnings: [
              `Pratinjau sementara: ${i + 1} dari ${sources.length} bagian generasi selesai. Audit dan penggabungan akhir masih berjalan.`,
            ],
          },
          provider,
          parts[0].result.guidance,
        );
        preview.projectTitle += " — pratinjau sementara";
        preview.summary =
          "Hasil bertahap; pemeriksaan dan bagian lain masih diproses.";
        preview.tokenUsage = currentTokenUsage();
        if (validateUpload)
          preview.documentValidation = {
            status: "audit_incomplete",
            source: "extracted_text",
            sourceChars: text.length,
            chunksChecked: 0,
            repairAttempts: 0,
            requirements: [],
            scope: "source_parts",
            notes: [
              "Generasi masih berjalan. Ini belum merupakan hasil akhir atau kelulusan audit.",
            ],
          };
        onProgress({
          stage: "generate",
          percent: 40 + Math.floor(((i + 1) / sources.length) * 30),
          work: {
            phase: "generation",
            completed: i + 1,
            total: sources.length,
          },
          label: `Pratinjau sementara bagian ${i + 1}`,
          detail:
            "Bagian yang selesai dapat ditinjau sambil menunggu proses berikutnya.",
          status: "active",
          preview,
        });
      }
    } catch (error) {
      checkGeneration();
      if (!parts.length) throw error;
      if (error instanceof ProviderError) limitEvents.push(...error.events);
      notes.push(
        `Hasil sementara: bagian berikutnya belum selesai. ${error instanceof Error ? error.message : "Provider gagal."}`,
      );
      break;
    }
  }
  const merged = mergeDocuments(parts.map((p) => p.result.document));
  let document = merged.document;
  const readChars = parts.reduce((n, p) => n + p.source.length, 0);
  const completeSource = readChars === text.length;
  if (!completeSource)
    notes.push(
      `Baru ${readChars} dari ${text.length} karakter sumber selesai dibuat menjadi rancangan. Hasil ini belum mencakup seluruh dokumen.`,
    );
  let coverage: DocumentCoverage | undefined;
  if (validateUpload) {
    const requirements: DocumentCoverage["requirements"] = [];
    let checked = 0;
    let unavailable = !completeSource;
    if (completeSource)
      for (const [index, part] of parts.entries()) {
        onProgress?.({
          stage: "guardrail",
          percent: 72 + Math.floor((index / parts.length) * 16),
          work: { phase: "audit", completed: index, total: parts.length },
          label: `Audit awal bagian ${index + 1} dari ${parts.length}`,
          detail:
            "Membandingkan teks bagian dengan draft bagian terkait agar konteks tetap kecil.",
          status: "active",
        });
        try {
          const report = await auditDocument(
            part.source,
            part.result.document,
            async (source, draft) => {
              const raw = await completeUsingCandidates(
                getProviderConfig(provider).apiKey,
                {
                  model: part.result.model,
                  temperature: 0,
                  max_completion_tokens: 2048,
                  response_format: {
                    type: "json_schema",
                    json_schema: {
                      name: "brd_document_coverage",
                      strict: true,
                      schema: COVERAGE_SCHEMA,
                    },
                  },
                  messages: [
                    { role: "system", content: COVERAGE_PROMPT },
                    {
                      role: "user",
                      content: JSON.stringify({
                        source_text: source,
                        draft,
                        fixed_inventory: null,
                      }),
                    },
                  ],
                },
                provider,
                "validate",
                scopedProgress("audit", index, parts.length),
              );
              try {
                return parseJson(raw);
              } catch {
                throw new DocumentCoverageError();
              }
            },
            undefined,
            6000,
            reuseCache
              ? cacheKey(
                  "part-audit-v1",
                  getProviderConfig(provider).apiKey,
                  provider,
                  part.result.model,
                  COVERAGE_PROMPT,
                )
              : undefined,
          );
          checked += report.chunksChecked;
          onProgress?.({
            stage: "guardrail",
            percent: 72 + Math.floor(((index + 1) / parts.length) * 16),
            label: `Audit awal bagian ${index + 1} selesai`,
            work: { phase: "audit", completed: index + 1, total: parts.length },
            status: "active",
          });
          requirements.push(
            ...report.requirements.map((row) => {
              const targets = row.target_ids
                .map((id) => merged.targetMaps[index].get(id))
                .filter((id): id is string => Boolean(id));
              return {
                ...row,
                id: `part-${index + 1}-${row.id}`,
                target_ids: targets,
                status:
                  row.status === "covered" && !targets.length
                    ? ("missing" as const)
                    : row.status,
              };
            }),
          );
        } catch (error) {
          checkGeneration();
          unavailable = true;
          if (error instanceof ProviderError) limitEvents.push(...error.events);
          notes.push(
            `Audit belum selesai untuk semua bagian. Pratinjau belum terverifikasi lengkap. ${error instanceof Error ? error.message : "Audit gagal."}`,
          );
          break;
        }
      }
    coverage = {
      status: unavailable
        ? "audit_incomplete"
        : requirements.every((r) => r.status === "covered")
          ? "passed"
          : "blocked",
      source: "extracted_text",
      sourceChars: text.length,
      chunksChecked: checked,
      repairAttempts: 0,
      requirements,
      scope: "source_parts",
      notes: [
        "Audit awal dilakukan per bagian sumber terhadap draft bagiannya; integrasi akhir tetap perlu ditinjau.",
      ],
    };
    const missing = requirements.filter((r) => r.status !== "covered");
    if (!unavailable && missing.length) {
      const repair = repairContext(document, missing);
      if (repair.selected) {
        coverage.repairAttempts = 1;
        coverage.postRepairAudit = "skipped";
        try {
          const patch = await extractDocument(
            repair.text,
            fileName,
            parts[0].result.model,
            repairProgress,
            provider,
            "repair",
            reuseCache,
          );
          document = mergeDocuments([document, patch.document]).document;
          coverage.status = "repaired_unverified";
          coverage.notes!.push(
            `Satu perbaikan berfokus pada ${repair.selected} dari ${missing.length} catatan. Seluruh catatan awal dipertahankan untuk peninjauan; tidak ada audit AI kedua.`,
          );
        } catch (error) {
          checkGeneration();
          coverage.status = "repair_failed";
          if (error instanceof ProviderError) limitEvents.push(...error.events);
          coverage.notes!.push(
            `Perbaikan belum selesai; rancangan awal tetap ditampilkan. ${error instanceof Error ? error.message : "Perbaikan gagal."}`,
          );
        }
      } else {
        coverage.status = "audit_incomplete";
        coverage.notes!.push(
          "Konteks minimum perbaikan melebihi anggaran; tidak ada permintaan perbaikan yang dikirim.",
        );
      }
    }
  }
  validateBrdDocument(document);
  const first = parts[0].result;
  const guidance = {
    ...first.guidance,
    ruleIds: [...new Set(parts.flatMap((p) => p.result.guidance.ruleIds))],
  };
  const prototype = makePrototype(
    document,
    fileName,
    first.model,
    {
      totalChars: text.length,
      totalWords: text.trim().split(/\s+/).length,
      pageCount,
      charsReadByModel: readChars,
      coveragePercent: Math.floor((readChars / text.length) * 100),
      chunksProcessed: parts.length,
      readMode: "chunked-generation",
      readSource: "text_only",
      parser,
      parserVersion,
      warnings: [
        ...notes,
        `Rancangan digabung dari ${parts.length} bagian. Pembagian menjaga ukuran tiap permintaan; total token seluruh dokumen dapat tetap besar.`,
      ],
    },
    provider,
    guidance,
  );
  if (!completeSource) {
    prototype.projectTitle += " — pratinjau sementara";
    prototype.summary =
      "Sebagian sumber belum selesai diproses. " + prototype.summary;
  }
  prototype.documentValidation = coverage;
  const limited = [
    ...parts.flatMap((p) => p.result.events),
    ...limitEvents,
  ].filter((event) => [429, 413].includes(event.statusCode || 0));
  prototype.tokenLimit = { hit: limited.length > 0, events: limited };
  onProgress?.({
    stage: "guardrail",
    percent: 94,
    label: completeSource
      ? "Gabungan rancangan siap"
      : "Pratinjau sementara siap",
    detail: `${parts.length} bagian dibuat; penggabungan dan mapping berjalan lokal.`,
    status: completeSource ? "done" : "warning",
  });
  return { status: "ok", prototype };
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
    if (provider === "groq" && text.length > 2400)
      return await generatePartitionedPrototype(
        text,
        fileName,
        model,
        pageCount,
        onProgress,
        warnings,
        provider,
        parser,
        parserVersion,
        validateUpload,
        reuseCache,
      );
    let result: Awaited<ReturnType<typeof extractDocument>>;
    try {
      result = await extractDocument(
        context,
        fileName,
        model,
        onProgress,
        provider,
        "generate",
        reuseCache,
      );
    } catch (error) {
      checkGeneration();
      if (
        provider === "groq" &&
        text.length > 512 &&
        ((error instanceof ProviderError && error.requestTooLarge) ||
          error instanceof OutputTruncatedError)
      )
        return await generatePartitionedPrototype(
          text,
          fileName,
          model,
          pageCount,
          onProgress,
          warnings,
          provider,
          parser,
          parserVersion,
          validateUpload,
          reuseCache,
          Math.max(256, Math.floor(text.length / 2)),
        );
      throw error;
    }
    let documentValidation: DocumentCoverage | undefined;
    if (validateUpload) {
      const auditScope = reuseCache
        ? cacheKey(
            "audit-v3-initial-only",
            key,
            provider,
            getProviderCandidates(provider, result.model, disabledModels),
            COVERAGE_PROMPT,
            COVERAGE_SCHEMA,
          )
        : undefined;
      const audit = (source: string, document: BrdDocument) =>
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
                schema: COVERAGE_SCHEMA,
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
                  fixed_inventory: null,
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
      try {
        documentValidation = await auditDocument(
          text,
          result.document,
          audit,
          undefined,
          provider === "groq" ? 6000 : 12000,
          auditScope,
        );
      } catch (error) {
        checkGeneration();
        if (error instanceof ProviderError) result.events.push(...error.events);
        documentValidation = {
          status: "audit_incomplete",
          source: "extracted_text",
          sourceChars: text.length,
          chunksChecked: 0,
          repairAttempts: 0,
          requirements: [],
          notes: [
            `Audit belum selesai; rancangan awal ditampilkan untuk ditinjau. ${error instanceof Error ? error.message : "Audit gagal."}`,
          ],
        };
      }
      if (documentValidation.status === "blocked") {
        const missing = documentValidation.requirements.filter(
          (r) => r.status !== "covered",
        );
        onProgress?.({
          stage: "guardrail",
          percent: 84,
          label: "Melengkapi kebutuhan yang belum terpenuhi",
          detail: `${missing.length} catatan audit menjadi dasar satu perbaikan. Hasil yang valid langsung diteruskan ke mapping komponen tanpa audit AI kedua.`,
          status: "warning",
        });
        const repair = repairContext(result.document, missing);
        if (!repair.selected) {
          documentValidation = {
            ...documentValidation,
            status: "audit_incomplete",
            notes: [
              "Konteks minimum perbaikan terlalu besar. Rancangan awal ditampilkan tanpa permintaan tambahan.",
            ],
          };
        } else {
          try {
            const patch = await extractDocument(
              repair.text,
              fileName,
              result.model,
              onProgress,
              provider,
              "repair",
              reuseCache,
            );
            result = {
              ...patch,
              document: mergeDocuments([result.document, patch.document])
                .document,
              events: [...result.events, ...patch.events],
            };
            documentValidation = {
              ...documentValidation,
              status: "repaired_unverified",
              repairAttempts: 1,
              postRepairAudit: "skipped",
              notes: [
                `Satu perbaikan berfokus pada ${repair.selected} dari ${missing.length} catatan. Semua catatan awal tetap tersedia untuk peninjauan.`,
              ],
            };
          } catch (error) {
            checkGeneration();
            if (error instanceof ProviderError)
              result.events.push(...error.events);
            documentValidation = {
              ...documentValidation,
              status: "repair_failed",
              repairAttempts: 1,
              postRepairAudit: "skipped",
              notes: [
                `Perbaikan belum selesai; rancangan awal tetap ditampilkan. ${error instanceof Error ? error.message : "Perbaikan gagal."}`,
              ],
            };
          }
        }
      }
    }
    validateBrdDocument(result.document);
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
    checkGeneration();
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
    checkGeneration();
    if (error instanceof ProviderError && [429, 413].includes(error.status))
      return limitResult(error);
    throw error;
  }
}
