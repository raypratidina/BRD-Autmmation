import registry from "@/design-system/component-registry.json";
import { validateGeneratedCode } from "./guardrails";
import { getModelSettings } from "./model-settings";
import { AVAILABLE_MODELS } from "./models";
import type {
  CodegenResult,
  DocumentReadMetrics,
  GeneratedPrototype,
  TokenLimitEvent,
} from "./types";

const ALLOWED_MODEL_IDS = new Set<string>(AVAILABLE_MODELS.map((m) => m.id));
const FULL_CONTEXT_CHAR_LIMIT = 10000;
const CHUNK_CHAR_SIZE = 7500;

function detectTokenLimitEvent(err: unknown, modelId: string): TokenLimitEvent | null {
  const msg = err instanceof Error ? err.message : String(err);
  const isRateOrTokenLimit =
    /\b(429|413)\b/.test(msg) ||
    /rate_limit_exceeded|tokens per minute|OTPM|TPM|quota/i.test(msg);

  if (!isRateOrTokenLimit) return null;

  const statusMatch = msg.match(/\((\d{3})\)/);
  const statusCode = statusMatch ? Number(statusMatch[1]) : undefined;
  const limitMatch = msg.match(/Limit\s+(\d+),\s*(?:Used\s+(\d+),\s*)?Requested\s+(\d+)/i);
  const retryMatch = msg.match(/try again in\s+([0-9.]+s)/i);

  let reason = `Token/Rate limit tercapai pada ${modelId}`;
  if (limitMatch) {
    reason = `Limit ${limitMatch[1]} token terlampaui (diminta ${limitMatch[3]} token)`;
  }
  if (retryMatch) {
    reason += ` — tunggu ${retryMatch[1]}`;
  }

  return { provider: "groq", modelId, statusCode, reason };
}

export function resolveGroqModel(requested?: string): string {
  const trimmed = requested?.trim();
  if (trimmed && ALLOWED_MODEL_IDS.has(trimmed)) {
    return trimmed;
  }
  const envGroq = process.env.GROQ_MODEL?.trim();
  return envGroq && ALLOWED_MODEL_IDS.has(envGroq) ? envGroq : "openai/gpt-oss-120b";
}

function getMaxTokensForModel(modelId: string): number {
  if (modelId === "qwen/qwen3.8-27b") return 950;
  return 2800;
}

function buildCodegenPrompt(text: string, fileName: string): string {
  return `Kamu adalah Principal Product Designer & Senior React/Tailwind Engineer.
Tugasmu: berdasarkan hasil analisa menyeluruh terhadap Business Requirement Document (BRD) di bawah, rancang dan bangun sebuah **DESIGN PAGE LENGKAP (Full Web Application / Multi-Page Prototype)** — BUKAN sekadar potongan komponen terpisah.

Prinsip Desain Halaman (Page-Level Design):
1. **Struktur Halaman Utuh (App Shell)**:
   - Selalu bungkus desain dengan **Top Navbar** (brand/logo produk sesuai BRD, menu navigasi antar-halaman, role switcher / profil user) atau **Sidebar Navigation** jika dokumen menggambarkan portal operasional/internal.
   - Setiap halaman/view di dalamnya wajib memiliki **PageHeader** (breadcrumbs, judul halaman, deskripsi singkat, dan tombol aksi utama).
   - Susun **hierarki visual halaman yang utuh**: Header/Navigasi → Hero/Summary atau Stepper/Tabs → Konten Utama (mis. 2-column detail + sidebar info, multi-step wizard page, catalog + filter + cart, atau workspace table + action panel) → Footer/Action bar.
2. **Multi-Page & Interaktif**:
   - Semua halaman/alur penting yang disebut di BRD harus bisa diklik dan dijelajahi langsung di dalam prototype (menggunakan state \`activePage\`, \`Tabs\`, \`Modal\`, form input, update status, dll.) dengan dummy data Bahasa Indonesia yang realistis sesuai domain BRD.
   - Sesuaikan tipe halaman dengan isi BRD (bisa berupa Customer Portal, Onboarding/OTP Flow, Approval Workspace, E-Commerce/Catalog, Detail & Review Page, atau Monitoring Portal).

Design System KIN yang WAJIB dipakai:
1. Komponen di "@/components/ds":
${registry.components.map((c) => `- ${c.name}: ${c.whenToUse}`).join("\n")}
2. Token Tailwind KIN (JANGAN pakai hex arbitrary seperti bg-[#...]):
   - Brand: bg-brand-primary (#ffdb1e), bg-brand-secondary (#112639), bg-brand-navy-900
   - Surface: bg-surface-default (#ffffff), bg-surface-secondary (#f9f9f9), bg-surface-disabled
   - Text: text-text-default, text-text-secondary, text-text-inverse, text-text-success, text-text-danger, text-text-info
   - Border & Radius & Shadow: border-border-default, border-border-secondary, rounded-kin-sm, rounded-kin-md, rounded-kin-lg, rounded-kin-full, shadow-kin-1

Aturan ketat untuk "tsxCode":
- Harus valid TypeScript/JSX dengan "export default function GeneratedPrototype() { ... }".
- Hanya boleh import dari:
  1) "react" (mis. import React, { useState } from "react";)
  2) "@/components/ds" (Button, Badge, Card, Input, DataTable, Alert, Modal, Tabs, PageHeader)
  3) "lucide-react" (HANYA pilih dari daftar icon berikut: AlertCircle, ArrowLeft, ArrowRight, Bell, Calendar, Check, CheckCircle2, ChevronDown, ChevronRight, Clock, CreditCard, DollarSign, Download, Edit, Eye, FileText, Filter, Home, Info, Lock, Mail, MapPin, Package, Phone, Plus, Search, Settings, ShieldCheck, ShoppingCart, Trash2, Upload, User, Users, Video, X)
- Untuk Card: props yang valid hanya title, subtitle, elevated, action, className, children.
- Untuk DataTable: props yang valid adalah columns ([{ key, label, type?: "text"|"badge"|"currency"|"date" }]), rows, striped, searchable, onRowClick.
- Untuk Button: variant="primary"|"secondary"|"tertiary"|"danger", size="sm"|"md"|"lg", icon?.
- Untuk Badge: variant="default"|"primary"|"success"|"warning"|"danger"|"info".
- Untuk Alert: variant="info"|"success"|"warning"|"danger", title, description.
- Untuk Modal: open, onClose, title, footer, children.
- Untuk Tabs: items ([{ id, label, count? }]), activeId, onChange.
- Untuk PageHeader: title, subtitle?, breadcrumbs?, actions?.
- Jaga kode TSX tetap bersih dan terstruktur (sekitar 120–220 baris) agar tidak terpotong batas token. Gunakan data dummy secukupnya (3–4 baris).

Format output WAJIB menggunakan 2 delimiter persis seperti ini (JANGAN bungkus TSX ke dalam JSON string):
===METADATA===
{
  "projectTitle": "string",
  "detectedFlowType": "string (contoh: 'Multi-step Onboarding & OTP', 'Approval Workflow', 'Product Catalog', 'Monitoring Dashboard')",
  "summary": "string (1-2 kalimat ringkasan UX yang di-generate)",
  "screensList": ["string (daftar tab/step/halaman di dalam prototype)"],
  "usedComponents": ["ds-button", "ds-card"],
  "extractedContext": {
    "businessGoal": "string (tujuan bisnis utama dari keseluruhan dokumen)",
    "actors": ["string (daftar aktor/role yang disebut di dokumen)"],
    "keyRequirements": ["string (3-6 poin requirement/fitur paling krusial dari awal sampai akhir dokumen)"]
  }
}
===TSX===
import React, { useState } from "react";
...

Nama file: ${fileName}
Isi BRD Lengkap (${text.length} karakter — BACA SELURUHNYA dari awal sampai akhir):
${text}`;
}

type ExtractedContext = NonNullable<DocumentReadMetrics["extractedContext"]>;
type PrototypeMeta = Omit<
  GeneratedPrototype,
  "sourceFileName" | "generatedBy" | "modelUsed" | "tsxCode" | "documentMetrics"
> & { extractedContext?: ExtractedContext };

function parseTaggedResponse(raw: string): PrototypeMeta & { tsxCode: string } {
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const metaSplit = cleaned.split("===METADATA===");
  const afterMeta = metaSplit.length > 1 ? metaSplit[1] : cleaned;
  const tsxSplit = afterMeta.split("===TSX===");

  if (tsxSplit.length < 2) {
    throw new Error("Format output LLM tidak memiliki delimiter ===TSX===");
  }

  const metaRaw = tsxSplit[0]
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const tsxRaw = tsxSplit[1]
    .trim()
    .replace(/^```(?:tsx|typescript|jsx|javascript)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const meta = JSON.parse(metaRaw) as PrototypeMeta;
  return { ...meta, tsxCode: tsxRaw };
}

async function callGroqTagged(
  system: string,
  user: string,
  apiKey: string,
  modelId: string
): Promise<{ data: PrototypeMeta & { tsxCode: string }; modelUsed: string }> {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: modelId,
      temperature: 0.25,
      max_tokens: getMaxTokensForModel(modelId),
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq API error (${res.status}): ${errText}`);
  }

  const json = await res.json();
  const raw = json?.choices?.[0]?.message?.content as string | undefined;
  if (!raw) throw new Error("Empty response from Groq");
  return { data: parseTaggedResponse(raw), modelUsed: modelId };
}

async function selfCorrectIfNeeded(
  result: PrototypeMeta & { tsxCode: string },
  apiKey: string,
  modelUsed: string
): Promise<PrototypeMeta & { tsxCode: string }> {
  let current = result;
  for (let attempt = 0; attempt < 2; attempt++) {
    const check = validateGeneratedCode(current.tsxCode);
    if (check.passed) return current;

    console.warn(
      `Guardrail auto-fix attempt ${attempt + 1} (groq:${modelUsed}):`,
      check.violations
    );

    const fixPrompt = `Kode React TSX berikut memiliki error validasi/sintaks:
${check.violations.map((v) => `- ${v}`).join("\n")}

Perbaiki error tersebut pada kode TSX di bawah ini agar valid TypeScript/JSX dan 100% mematuhi aturan Design System KIN (hanya import dari "react", "@/components/ds", "lucide-react", dan tanpa warna hex hardcoded).

Kode TSX yang error:
${current.tsxCode}

Kembalikan HANYA kode TSX yang sudah diperbaiki setelah delimiter ===TSX=== (tidak perlu mengulang ===METADATA===):
===TSX===
import React, ...`;

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelUsed,
        temperature: 0.15,
        max_tokens: getMaxTokensForModel(modelUsed),
        messages: [
          {
            role: "system",
            content:
              "You fix JSX/TypeScript syntax errors and output ===TSX=== followed by valid React TSX.",
          },
          { role: "user", content: fixPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Groq auto-fix error (${res.status}): ${errText}`);
    }

    const json = await res.json();
    const raw = ((json?.choices?.[0]?.message?.content as string | undefined) || "")
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .trim();
    const tsxPart = raw.includes("===TSX===") ? raw.split("===TSX===")[1] : raw;
    const cleanTsx = tsxPart
      .trim()
      .replace(/^```(?:tsx|typescript|jsx|javascript)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    if (cleanTsx.includes("export default")) {
      current = { ...current, tsxCode: cleanTsx };
    }
  }
  return current;
}

function extractLocalChunkSummary(chunk: string): string {
  const lines = chunk
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 3);
  return lines.slice(0, 40).join("\n").slice(0, 2200);
}

async function summarizeChunkWithGroq(
  chunk: string,
  chunkIndex: number,
  totalChunks: number,
  apiKey: string,
  allowedChunkModels: string[]
): Promise<string> {
  for (const chunkModel of allowedChunkModels) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: chunkModel,
          temperature: 0.1,
          max_tokens: 550,
          messages: [
            {
              role: "system",
              content:
                "Ekstrak secara padat semua aktor/role, tujuan bisnis, halaman/step, field input, aturan validasi, dan status dari potongan BRD ini dalam Bahasa Indonesia.",
            },
            {
              role: "user",
              content: `Bagian ${chunkIndex + 1} dari ${totalChunks}:\n\n${chunk}`,
            },
          ],
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const content = (json?.choices?.[0]?.message?.content as string | undefined) || "";
        return content.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
      }
    } catch {
      // try next model
    }
  }

  return extractLocalChunkSummary(chunk);
}

async function prepareDocumentForGroq(
  text: string,
  pageCount: number,
  apiKey: string,
  disabledSet: Set<string>
): Promise<{
  effectiveText: string;
  metrics: Omit<DocumentReadMetrics, "extractedContext">;
}> {
  const totalChars = text.length;
  const totalWords = text ? text.split(/\s+/).length : 0;

  if (totalChars <= FULL_CONTEXT_CHAR_LIMIT) {
    return {
      effectiveText: text,
      metrics: {
        totalChars,
        totalWords,
        pageCount,
        charsReadByModel: totalChars,
        coveragePercent: 100,
        chunksProcessed: 1,
        readMode: "full-context",
      },
    };
  }

  const chunks: string[] = [];
  for (let i = 0; i < totalChars; i += CHUNK_CHAR_SIZE) {
    chunks.push(text.slice(i, i + CHUNK_CHAR_SIZE));
  }

  const chunkModels = ["openai/gpt-oss-20b", "qwen/qwen3.8-27b", "openai/gpt-oss-120b"].filter(
    (id) => !disabledSet.has(id)
  );

  const summaries: string[] = [];
  for (let idx = 0; idx < chunks.length; idx++) {
    summaries.push(await summarizeChunkWithGroq(chunks[idx], idx, chunks.length, apiKey, chunkModels));
  }

  const synthesized = summaries
    .map((s, idx) => `## Bagian ${idx + 1}/${chunks.length}\n${s}`)
    .join("\n\n")
    .slice(0, 10000);

  return {
    effectiveText: synthesized,
    metrics: {
      totalChars,
      totalWords,
      pageCount,
      charsReadByModel: totalChars,
      coveragePercent: 100,
      chunksProcessed: chunks.length,
      readMode: "chunked-synthesis",
    },
  };
}

function buildGroqCandidates(primaryModel: string, disabledSet: Set<string>): string[] {
  const list: string[] = [];
  if (!disabledSet.has(primaryModel)) {
    list.push(primaryModel);
  }
  for (const m of AVAILABLE_MODELS) {
    if (!disabledSet.has(m.id) && !list.includes(m.id)) {
      list.push(m.id);
    }
  }
  return list;
}

export async function generateDynamicPrototype(
  text: string,
  fileName: string,
  model?: string,
  pageCount = 1
): Promise<CodegenResult> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) {
    return {
      status: "token_limit",
      error: "GROQ_API_KEY belum dipasang. Klik tombol API Key di pojok kanan atas untuk memasangnya.",
      tokenLimit: { hit: true, events: [] },
    };
  }

  const primaryModel = resolveGroqModel(model);
  const { disabledModels } = await getModelSettings();
  const disabledSet = new Set(disabledModels);
  const candidates = buildGroqCandidates(primaryModel, disabledSet);

  if (candidates.length === 0) {
    return {
      status: "token_limit",
      error: "Tidak ada model Groq yang aktif. Nyalakan minimal 1 model di menu Model (On/Off).",
      tokenLimit: { hit: true, events: [] },
    };
  }

  const tokenLimitEvents: TokenLimitEvent[] = [];
  const prepared = await prepareDocumentForGroq(text, pageCount, groqKey, disabledSet);

  for (const candidateModel of candidates) {
    try {
      const { data: result, modelUsed } = await callGroqTagged(
        "You output ===METADATA=== JSON followed by ===TSX=== React + Tailwind code constrained to Design System KIN.",
        buildCodegenPrompt(prepared.effectiveText, fileName),
        groqKey,
        candidateModel
      );
      const verified = await selfCorrectIfNeeded(result, groqKey, modelUsed);
      const { extractedContext, ...rest } = verified;
      return {
        status: "ok",
        prototype: {
          ...rest,
          sourceFileName: fileName,
          generatedBy: "groq",
          modelUsed,
          documentMetrics: {
            ...prepared.metrics,
            extractedContext,
          },
          tokenLimit: {
            hit: tokenLimitEvents.length > 0,
            events: tokenLimitEvents,
          },
        },
      };
    } catch (err) {
      const limitEvent = detectTokenLimitEvent(err, candidateModel);
      if (limitEvent) {
        tokenLimitEvents.push(limitEvent);
      }
      console.warn(`Groq codegen gagal dengan ${candidateModel}:`, err);
    }
  }

  return {
    status: "token_limit",
    error:
      "Token limit tercapai pada seluruh model Groq yang aktif. Tidak ada design yang di-generate — silakan tunggu beberapa saat atau ganti API key.",
    tokenLimit: {
      hit: true,
      events: tokenLimitEvents,
    },
  };
}

export async function iterateDynamicPrototype(
  current: GeneratedPrototype,
  instruction: string,
  model?: string
): Promise<CodegenResult> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) {
    return {
      status: "token_limit",
      error: "GROQ_API_KEY belum dipasang.",
      tokenLimit: { hit: true, events: [] },
    };
  }

  const primaryModel = resolveGroqModel(model || current.modelUsed);
  const { disabledModels } = await getModelSettings();
  const candidates = buildGroqCandidates(primaryModel, new Set(disabledModels));
  const tokenLimitEvents: TokenLimitEvent[] = [];

  const prompt = `Modifikasi kode React + Tailwind berikut sesuai instruksi revisi dari PM.
Tetap patuhi semua aturan Design System KIN (hanya import dari "react", "@/components/ds", "lucide-react", dan tanpa warna hex hardcoded).

Instruksi PM: "${instruction}"

Metadata saat ini:
${JSON.stringify({
  projectTitle: current.projectTitle,
  detectedFlowType: current.detectedFlowType,
  summary: current.summary,
  screensList: current.screensList,
  usedComponents: current.usedComponents,
})}

Kode TSX saat ini:
${current.tsxCode}

Kembalikan output dengan format persis:
===METADATA===
{ "projectTitle": "...", "detectedFlowType": "...", "summary": "...", "screensList": [...], "usedComponents": [...] }
===TSX===
import React, ...`;

  for (const candidateModel of candidates) {
    try {
      const res = await callGroqTagged(
        "You output ===METADATA=== JSON followed by ===TSX=== updated React + Tailwind code.",
        prompt,
        groqKey,
        candidateModel
      );
      const verified = await selfCorrectIfNeeded(res.data, groqKey, res.modelUsed);
      const { extractedContext, ...rest } = verified;
      return {
        status: "ok",
        prototype: {
          ...rest,
          sourceFileName: current.sourceFileName,
          generatedBy: "groq",
          modelUsed: res.modelUsed,
          documentMetrics: current.documentMetrics
            ? {
                ...current.documentMetrics,
                extractedContext: extractedContext || current.documentMetrics.extractedContext,
              }
            : undefined,
          tokenLimit: {
            hit: tokenLimitEvents.length > 0,
            events: tokenLimitEvents,
          },
        },
      };
    } catch (err) {
      const limitEvent = detectTokenLimitEvent(err, candidateModel);
      if (limitEvent) {
        tokenLimitEvents.push(limitEvent);
      }
    }
  }

  return {
    status: "token_limit",
    error: "Token limit tercapai pada seluruh model Groq saat menerapkan revisi.",
    tokenLimit: {
      hit: true,
      events: tokenLimitEvents,
    },
  };
}
