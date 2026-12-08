"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Eye,
  FileText,
  MessageSquare,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Smartphone,
  Sparkles,
  Upload,
} from "lucide-react";
import { Alert, Badge, Button, Card, Input, Modal } from "@/components/ds";
import { DocumentValidationReport } from "@/components/DocumentValidationReport";
import type { DocumentCoverage } from "@/lib/engine/document-coverage";
import { TokenUsageReport } from "@/components/TokenUsageReport";
import { SettingsMenu } from "@/components/SettingsMenu";
import { PreviewEmptyState } from "@/components/PreviewEmptyState";
import { ResponsiveInputPanel } from "@/components/ResponsiveInputPanel";
import { PrototypeCanvas } from "@/components/prototype/PrototypeCanvas";
import { DynamicCodeRenderer } from "@/components/DynamicCodeRenderer";
import { GenerationProgressPanel } from "@/components/GenerationProgressPanel";
import { HowToUseModal, type HowToUseTabId } from "@/components/HowToUseModal";
import registry from "@/design-system/component-registry.json";
import {
  AVAILABLE_MODELS,
  PROVIDER_LABELS,
  isAiProvider,
  type AiProvider,
  type AiModelId,
  type ModelOption,
} from "@/lib/models";
import type {
  GeneratedPrototype,
  GenerationProgressEvent,
  GuardrailReport,
  TokenLimitInfo,
  TokenUsageInfo,
} from "@/lib/types";

const SAMPLE_BRD = `# Flow Registrasi & Verifikasi OTP Nasabah

Dokumen kebutuhan bisnis untuk proses onboarding nasabah baru pada aplikasi mobile Android melalui verifikasi nomor HP dan OTP.

## Alur Bisnis
1. Langkah 1: Nasabah mengisi Nama Lengkap, Email, dan Nomor HP, lalu menekan "Kirim Kode OTP".
2. Langkah 2: Nasabah memasukkan 6-digit kode OTP dengan opsi kirim ulang kode dan tombol verifikasi.
3. Langkah 3: Setelah verifikasi berhasil, tampilkan ringkasan akun aktif dan tombol mulai eksplorasi layanan.`;

export default function HomePage() {
  const [inputSource, setInputSource] = useState<"upload" | "prompt">("upload");
  const [brdText, setBrdText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [modelsList, setModelsList] = useState<ModelOption[]>(AVAILABLE_MODELS);
  const [disabledModels, setDisabledModels] = useState<string[]>([]);
  const [showModelsModal, setShowModelsModal] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<AiProvider>("groq");
  const [selectedModel, setSelectedModel] = useState<AiModelId>(
    AVAILABLE_MODELS[0].id,
  );
  const [loading, setLoading] = useState(false);
  const [failedUsage, setFailedUsage] = useState<TokenUsageInfo | null>(null);
  const [failedValidation, setFailedValidation] =
    useState<DocumentCoverage | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [prototype, setPrototype] = useState<GeneratedPrototype | null>(null);
  const [guardrail, setGuardrail] = useState<GuardrailReport | null>(null);
  const [tokenLimitFailure, setTokenLimitFailure] = useState<{
    message: string;
    tokenLimit?: TokenLimitInfo;
  } | null>(null);
  const [viewport, setViewport] = useState<"auto" | "desktop" | "mobile">(
    "auto",
  );
  const [viewMode, setViewMode] = useState<"preview" | "code">("preview");

  const [iterationInput, setIterationInput] = useState("");
  const [iterating, setIterating] = useState(false);
  const [showRegistry, setShowRegistry] = useState(false);
  const [showActionPanel, setShowActionPanel] = useState(true);
  const [inputPanelExpanded, setInputPanelExpanded] = useState(true);
  const [showIteratePanel, setShowIteratePanel] = useState(true);
  const [showHowToUse, setShowHowToUse] = useState(false);
  const [howToUseTab, setHowToUseTab] = useState<HowToUseTabId>("how-to-use");
  const [copied, setCopied] = useState(false);

  // Real-time generation progress state
  const [progressMode, setProgressMode] = useState<"generate" | "iterate">(
    "generate",
  );
  const [progressEvents, setProgressEvents] = useState<
    GenerationProgressEvent[]
  >([]);
  const [currentProgress, setCurrentProgress] =
    useState<GenerationProgressEvent | null>(null);
  const [displayPercent, setDisplayPercent] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // API Key Manager state
  const [showApiModal, setShowApiModal] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [savingApiKey, setSavingApiKey] = useState(false);
  const [apiKeyFeedback, setApiKeyFeedback] = useState<{
    type: "success" | "danger";
    message: string;
  } | null>(null);
  const [keyStatus, setKeyStatus] = useState<{
    groq: { configured: boolean; masked: string | null };
    openrouter?: { configured: boolean; masked: string | null };
  } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/settings/api-key").then((response) => response.json()),
      fetch("/api/models").then((response) => response.json()),
    ])
      .then(([keys, data]) => {
        if (!active) return;
        if (keys?.groq) setKeyStatus(keys);
        const models: ModelOption[] =
          Array.isArray(data?.models) && data.models.length
            ? data.models
            : AVAILABLE_MODELS;
        const disabled: string[] = Array.isArray(data?.disabledModels)
          ? data.disabledModels
          : [];
        const provider = isAiProvider(keys?.activeProvider)
          ? keys.activeProvider
          : isAiProvider(data?.activeProvider)
            ? data.activeProvider
            : "groq";
        const options = models.filter(
          (model) =>
            model.provider === provider && !disabled.includes(model.id),
        );
        setModelsList(models);
        setDisabledModels(disabled);
        setSelectedProvider(provider);
        setSelectedModel(
          options.find((model) => model.id === data?.defaultModel)?.id ||
            options[0]?.id ||
            "",
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const enabledModels = modelsList.filter(
    (m) => m.provider === selectedProvider && !disabledModels.includes(m.id),
  );
  const providerLabel = PROVIDER_LABELS[selectedProvider];
  const activeModel = enabledModels.find((model) => model.id === selectedModel);
  const selectProvider = (provider: AiProvider) => {
    setSelectedProvider(provider);
    const first = modelsList.find(
      (m) => m.provider === provider && !disabledModels.includes(m.id),
    );
    setSelectedModel(first?.id || "");
    setApiKeyInput("");
    setApiKeyFeedback(null);
  };

  const handleToggleModel = async (
    modelId: string,
    currentlyEnabled: boolean,
  ) => {
    const nextDisabled = currentlyEnabled
      ? Array.from(new Set([...disabledModels, modelId]))
      : disabledModels.filter((id) => id !== modelId);

    setDisabledModels(nextDisabled);
    if (currentlyEnabled && selectedModel === modelId) {
      const nextActive = modelsList.find(
        (m) => m.provider === selectedProvider && !nextDisabled.includes(m.id),
      );
      setSelectedModel(nextActive?.id || "");
    }

    await fetch("/api/settings/models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ disabledModels: nextDisabled }),
    }).catch(() => {});
  };

  const handleToggleProviderAll = async (
    provider: AiProvider,
    enable: boolean,
  ) => {
    const providerIds = modelsList
      .filter((m) => m.provider === provider)
      .map((m) => m.id);
    const nextDisabled = enable
      ? disabledModels.filter((id) => !providerIds.includes(id))
      : Array.from(new Set([...disabledModels, ...providerIds]));

    setDisabledModels(nextDisabled);
    if (!enable && providerIds.includes(selectedModel)) {
      const nextActive = modelsList.find(
        (m) => m.provider === selectedProvider && !nextDisabled.includes(m.id),
      );
      setSelectedModel(nextActive?.id || "");
    }

    await fetch("/api/settings/models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ disabledModels: nextDisabled }),
    }).catch(() => {});
  };

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) return;
    setSavingApiKey(true);
    setApiKeyFeedback(null);
    try {
      const res = await fetch("/api/settings/api-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: apiKeyInput.trim(),
          provider: selectedProvider,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memasang API key");
      setKeyStatus({ groq: data.groq, openrouter: data.openrouter });
      setApiKeyInput("");
      setApiKeyFeedback({
        type: "success",
        message: `${PROVIDER_LABELS[selectedProvider]} (${data.masked}) terverifikasi dan aktif. ${data.persisted === false ? "Key aktif untuk sesi ini; pasang kembali jika server dimulai ulang." : "Key tersimpan untuk penggunaan berikutnya."}`,
      });
    } catch (err) {
      setApiKeyFeedback({
        type: "danger",
        message: err instanceof Error ? err.message : "Gagal memasang API key",
      });
    } finally {
      setSavingApiKey(false);
    }
  };

  const isBusy = loading || iterating;
  const hasSourceInput =
    inputSource === "upload" ? Boolean(selectedFile) : Boolean(brdText.trim());
  const canGenerate = !isBusy && hasSourceInput && Boolean(activeModel);

  useEffect(() => {
    if (!isBusy) return;
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
      setDisplayPercent((prev) => {
        const stage = currentProgress?.stage ?? "parse";
        const ceiling =
          stage === "parse"
            ? 18
            : stage === "prepare"
              ? 36
              : stage === "generate"
                ? 70
                : stage === "guardrail"
                  ? 90
                  : 98;
        return prev < ceiling ? prev + 1 : prev;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isBusy, currentProgress?.stage]);

  const pushProgressEvent = (ev: GenerationProgressEvent) => {
    setCurrentProgress(ev);
    setProgressEvents((prev) => [...prev, ev]);
    setDisplayPercent((prev) => Math.max(prev, ev.percent));
  };

  const readNdjsonResult = async (res: Response) => {
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/x-ndjson") || !res.body) {
      const data = await res.json();
      if (!res.ok) {
        return { type: "error" as const, statusCode: res.status, ...data };
      }
      return { type: "done" as const, ...data };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalPayload:
      | {
          type: "done";
          prototype: GeneratedPrototype;
          guardrail: GuardrailReport;
          extractedPreview?: string;
        }
      | {
          type: "error";
          statusCode?: number;
          error: string;
          tokenLimit?: TokenLimitInfo;
          documentValidation?: DocumentCoverage;
          tokenUsage?: TokenUsageInfo;
        }
      | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        try {
          const parsed = JSON.parse(line);
          if (
            parsed.type === "preview" &&
            parsed.prototype &&
            parsed.guardrail
          ) {
            setPrototype(parsed.prototype);
            setGuardrail(parsed.guardrail);
          } else if (parsed.type === "progress" && parsed.event) {
            pushProgressEvent(parsed.event as GenerationProgressEvent);
          } else if (parsed.type === "done" || parsed.type === "error") {
            finalPayload = parsed;
          }
        } catch {
          // ignore malformed chunk
        }
      }
    }

    if (buffer.trim()) {
      try {
        const parsed = JSON.parse(buffer.trim());
        if (parsed.type === "preview" && parsed.prototype && parsed.guardrail) {
          setPrototype(parsed.prototype);
          setGuardrail(parsed.guardrail);
        } else if (parsed.type === "progress" && parsed.event) {
          pushProgressEvent(parsed.event as GenerationProgressEvent);
        } else if (parsed.type === "done" || parsed.type === "error") {
          finalPayload = parsed;
        }
      } catch {
        // ignore trailing partial chunk
      }
    }

    return finalPayload;
  };

  const handleGenerate = async () => {
    if (!canGenerate) return;
    const activeFile = inputSource === "upload" ? selectedFile : null;
    setLoading(true);
    setError(null);
    setFailedValidation(null);
    setFailedUsage(null);
    setPrototype(null);
    setGuardrail(null);
    setTokenLimitFailure(null);
    setProgressMode("generate");
    setElapsedSeconds(0);
    setDisplayPercent(6);
    const initialEv: GenerationProgressEvent = {
      stage: "parse",
      percent: 6,
      label: activeFile
        ? `Mengunggah ${activeFile.name}`
        : "Mengirim prompt ke server",
      detail:
        "Memulai pipeline analisis dokumen & codegen Design System KIN...",
      status: "active",
      timestamp: Date.now(),
    };
    setProgressEvents([initialEv]);
    setCurrentProgress(initialEv);

    try {
      let res: Response;
      if (activeFile) {
        const formData = new FormData();
        formData.append("file", activeFile);
        formData.append("model", selectedModel);
        formData.append("provider", selectedProvider);
        res = await fetch("/api/parse-brd", {
          method: "POST",
          headers: { "x-stream-progress": "1", Accept: "application/x-ndjson" },
          body: formData,
        });
      } else {
        res = await fetch("/api/parse-brd", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-stream-progress": "1",
            Accept: "application/x-ndjson",
          },
          body: JSON.stringify({
            text: brdText,
            fileName: "prompt-manual.md",
            model: selectedModel,
            provider: selectedProvider,
          }),
        });
      }

      const payload = await readNdjsonResult(res);
      if (!payload) {
        throw new Error("Tidak ada respon akhir dari server.");
      }

      if (payload.type === "error") {
        setFailedUsage(
          payload.tokenUsage || payload.tokenLimit?.tokenUsage || null,
        );
        setFailedValidation(payload.documentValidation || null);
        if (payload.tokenLimit) {
          setPrototype(null);
          setGuardrail(null);
          setTokenLimitFailure({
            message: payload.error || "Batas penggunaan AI tercapai.",
            tokenLimit: payload.tokenLimit,
          });
          return;
        }
        throw new Error(payload.error || "Gagal memproses Document");
      }

      setDisplayPercent(100);
      setFailedUsage(null);
      setPrototype(payload.prototype);
      setViewport("auto");
      setGuardrail(payload.guardrail);
      setViewMode("preview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  };

  const handleIterate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prototype || !iterationInput.trim()) return;
    setIterating(true);
    setError(null);
    setProgressMode("iterate");
    setElapsedSeconds(0);
    setDisplayPercent(8);
    const initialEv: GenerationProgressEvent = {
      stage: "parse",
      percent: 8,
      label: "Mengirim instruksi revisi PM",
      detail: `Menyiapkan pembaruan prototype berdasarkan instruksi "${iterationInput.trim().slice(0, 70)}"...`,
      status: "active",
      timestamp: Date.now(),
    };
    setProgressEvents([initialEv]);
    setCurrentProgress(initialEv);

    try {
      const res = await fetch("/api/iterate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-stream-progress": "1",
          Accept: "application/x-ndjson",
        },
        body: JSON.stringify({
          prototype,
          instruction: iterationInput,
          model: selectedModel,
          provider: selectedProvider,
        }),
      });

      const payload = await readNdjsonResult(res);
      if (!payload) {
        throw new Error("Tidak ada respon akhir dari server.");
      }

      if (payload.type === "error") {
        setFailedUsage(
          payload.tokenUsage || payload.tokenLimit?.tokenUsage || null,
        );
        if (payload.tokenLimit) {
          setTokenLimitFailure({
            message:
              payload.error || "Token limit tercapai saat menerapkan revisi.",
            tokenLimit: payload.tokenLimit,
          });
          return;
        }
        throw new Error(payload.error || "Gagal menerapkan revisi");
      }

      setDisplayPercent(100);
      setFailedUsage(null);
      setPrototype(payload.prototype);
      setViewport("auto");
      setGuardrail(payload.guardrail);
      setIterationInput("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal revisi");
    } finally {
      setIterating(false);
    }
  };

  const handleUseExamplePrompt = () => {
    if (isBusy) return;
    setShowActionPanel(true);
    setInputPanelExpanded(true);
    setInputSource("prompt");
    setBrdText(SAMPLE_BRD);
    window.requestAnimationFrame(() => {
      const editor = document.getElementById("manual-prompt");
      editor?.focus({ preventScroll: true });
      editor?.scrollIntoView({
        block: "center",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
    });
  };

  const handleCopyCode = async () => {
    if (!prototype?.tsxCode) return;
    await navigator.clipboard.writeText(prototype.tsxCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-border-default bg-surface-default px-4 sm:px-6 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-kin-md bg-brand-primary text-sm font-bold text-text-default">
            KIN
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold leading-5 text-text-default">
                KIN Design Automator
              </h1>
              <span className="hidden md:inline-flex">
                <Badge variant="success">BRD ke UI</Badge>
              </span>
            </div>
            <p className="hidden md:block mt-1 text-xs text-text-secondary">
              Ubah kebutuhan menjadi pratinjau aplikasi.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!showActionPanel && (
            <Button
              variant="tertiary"
              size="sm"
              onClick={() => {
                setShowActionPanel(true);
                setInputPanelExpanded(true);
              }}
              aria-label="Buka panel input"
              title="Buka panel input"
            >
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Buka panel input</span>
            </Button>
          )}
          <SettingsMenu
            onOpenSystem={() => {
              setHowToUseTab("how-it-works");
              setShowHowToUse(true);
            }}
            onOpenGuide={() => {
              setHowToUseTab("how-to-use");
              setShowHowToUse(true);
            }}
            onOpenModels={() => setShowModelsModal(true)}
            onOpenApi={() => {
              setApiKeyFeedback(null);
              setShowApiModal(true);
            }}
            onOpenDesignSystem={() => setShowRegistry(true)}
          />
        </div>
      </header>

      {/* Main Content */}
      <main
        className={[
          "flex-1 w-full mx-auto p-4 md:p-6 flex flex-col gap-6 transition-all",
          showActionPanel ? "max-w-7xl" : "max-w-[1600px]",
        ].join(" ")}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel (Action Section — collapsible) */}
          {showActionPanel && (
            <div className="lg:col-span-4 min-w-0 flex flex-col gap-5">
              <ResponsiveInputPanel
                expanded={inputPanelExpanded}
                onExpandedChange={setInputPanelExpanded}
              >
                <div className="flex flex-col gap-5">
                  <p className="flex items-center gap-2 text-xs text-text-info">
                    <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Panduan desain UI UX Pro Max aktif
                  </p>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="generation-provider"
                      className="text-sm font-semibold text-text-default"
                    >
                      Provider AI
                    </label>
                    <select
                      id="generation-provider"
                      value={selectedProvider}
                      disabled={isBusy}
                      onChange={(event) =>
                        selectProvider(event.target.value as AiProvider)
                      }
                      className="h-11 w-full min-w-0 px-3 text-sm border border-border-default rounded-kin-md bg-surface-default text-text-default outline-none focus:ring-2 focus:ring-brand-secondary/20 disabled:opacity-60"
                    >
                      <option value="groq">Groq</option>
                      <option value="openrouter">OpenRouter</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="ai-model-select"
                      className="text-sm font-semibold text-text-default"
                    >
                      Model AI ({providerLabel})
                    </label>
                    <select
                      id="ai-model-select"
                      value={selectedModel}
                      disabled={isBusy || enabledModels.length === 0}
                      onChange={(e) =>
                        setSelectedModel(e.target.value as AiModelId)
                      }
                      className="h-11 w-full min-w-0 px-3 text-sm text-text-default bg-surface-default border border-border-default rounded-kin-md outline-none focus:ring-2 focus:ring-brand-secondary/20 disabled:opacity-60"
                    >
                      {enabledModels.length === 0 ? (
                        <option value="">
                          Aktifkan model melalui Pengaturan
                        </option>
                      ) : (
                        enabledModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))
                      )}
                    </select>
                    {activeModel && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-text-secondary leading-5">
                        {activeModel.costTier && (
                          <Badge
                            variant={
                              activeModel.costTier === "paid"
                                ? "warning"
                                : "success"
                            }
                          >
                            {activeModel.costTier === "paid"
                              ? "Berbayar"
                              : "Gratis"}
                          </Badge>
                        )}
                        <span>{activeModel.description}</span>
                      </div>
                    )}
                  </div>

                  <fieldset
                    className="min-w-0 flex flex-col gap-3"
                    disabled={isBusy}
                  >
                    <legend className="text-sm font-semibold text-text-default mb-2">
                      Sumber input
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        {
                          value: "upload" as const,
                          label: "Unggah dokumen",
                          icon: Upload,
                        },
                        {
                          value: "prompt" as const,
                          label: "Prompt langsung",
                          icon: MessageSquare,
                        },
                      ].map(({ value, label, icon: Icon }) => (
                        <label key={value} className="min-w-0 cursor-pointer">
                          <input
                            type="radio"
                            name="input-source"
                            value={value}
                            checked={inputSource === value}
                            onChange={() => setInputSource(value)}
                            className="sr-only peer"
                          />
                          <span className="h-full flex flex-col items-center justify-center gap-2 rounded-kin-md border border-border-default p-3 text-center text-xs font-semibold text-text-secondary transition-colors peer-checked:border-brand-secondary peer-checked:bg-surface-info peer-checked:text-text-default peer-focus-visible:ring-2 peer-focus-visible:ring-brand-secondary peer-disabled:opacity-60">
                            <Icon className="w-5 h-5" />
                            {label}
                          </span>
                        </label>
                      ))}
                    </div>

                    {inputSource === "upload" ? (
                      <div className="flex flex-col gap-2">
                        <label className="relative flex flex-col items-center justify-center gap-2 px-4 py-5 border-2 border-dashed border-border-default rounded-kin-md bg-surface-secondary hover:border-brand-secondary focus-within:ring-2 focus-within:ring-brand-secondary cursor-pointer transition-colors">
                          <FileText className="w-6 h-6 text-text-secondary shrink-0" />
                          <span className="text-sm font-semibold text-text-default text-center break-all">
                            {selectedFile ? selectedFile.name : "Pilih dokumen"}
                          </span>
                          <span className="text-xs text-text-secondary text-center">
                            PDF, DOCX, Markdown, atau TXT · Maks. 20 MB
                          </span>
                          <input
                            type="file"
                            aria-label="Unggah dokumen"
                            accept=".pdf,.docx,.md,.txt"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) setSelectedFile(file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {selectedFile && (
                          <button
                            type="button"
                            onClick={() => setSelectedFile(null)}
                            className="text-xs text-text-danger text-left hover:underline cursor-pointer"
                          >
                            Hapus file
                          </button>
                        )}
                        <p className="text-xs text-text-secondary leading-5">
                          Hanya teks yang dibaca. Gambar diabaikan. PDF hasil
                          scan tanpa lapisan teks tidak dapat diproses.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="manual-prompt"
                            className="text-xs font-semibold text-text-default"
                          >
                            Prompt kebutuhan aplikasi
                          </label>
                          <button
                            type="button"
                            onClick={() => setBrdText(SAMPLE_BRD)}
                            className="text-xs font-semibold text-text-info hover:underline cursor-pointer"
                          >
                            Gunakan contoh
                          </button>
                        </div>
                        <textarea
                          id="manual-prompt"
                          rows={8}
                          value={brdText}
                          onChange={(e) => setBrdText(e.target.value)}
                          placeholder="Contoh: Buat aplikasi Android untuk toko online. Tampilkan beranda produk, pencarian, keranjang, dan profil dengan navigasi bawah."
                          aria-describedby="manual-prompt-help"
                          className="w-full p-3 text-sm bg-surface-default border border-border-default rounded-kin-md text-text-default outline-none focus:ring-2 focus:ring-brand-secondary/20 resize-y"
                        />
                        <p
                          id="manual-prompt-help"
                          className="text-xs text-text-secondary leading-5"
                        >
                          Ceritakan tujuan, pengguna, perangkat, halaman, dan
                          fitur yang dibutuhkan. Tidak perlu mengunggah dokumen.
                        </p>
                      </div>
                    )}
                  </fieldset>

                  {error && (
                    <Alert variant="danger" title="Error" description={error} />
                  )}

                  <Button
                    variant="primary"
                    size="lg"
                    onClick={handleGenerate}
                    disabled={!canGenerate}
                    className="w-full"
                  >
                    <Sparkles className="w-4 h-4" />
                    {loading
                      ? `Membuat pratinjau... (${displayPercent}%)`
                      : "Buat pratinjau"}
                  </Button>
                </div>
              </ResponsiveInputPanel>

              {failedUsage && (
                <Card title="Pemakaian token percobaan ini">
                  <TokenUsageReport usage={failedUsage} />
                </Card>
              )}
              {failedValidation && (
                <Card
                  title="Hasil validasi dokumen"
                  subtitle="Pratinjau belum tersedia. Periksa catatan pemeriksaan dokumen."
                >
                  <DocumentValidationReport report={failedValidation} />
                </Card>
              )}
              {prototype && guardrail && (
                <Card title="Hasil analisis" subtitle={prototype.summary}>
                  <div className="flex flex-col gap-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-text-secondary">Mode Engine</span>
                      <Badge variant="info">
                        {`${PROVIDER_LABELS[prototype.generatedBy]} (${prototype.modelUsed || "LLM"})`}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-text-secondary">Perangkat</span>
                      <Badge variant="primary">
                        {prototype.project_metadata?.device_target || "mobile"}{" "}
                        · {prototype.project_metadata?.viewport_width || 390}px
                      </Badge>
                    </div>
                    <p className="text-text-secondary">Mode baca: teks saja</p>
                    {prototype.tokenUsage && (
                      <TokenUsageReport usage={prototype.tokenUsage} />
                    )}
                    {prototype.documentValidation && (
                      <DocumentValidationReport
                        report={prototype.documentValidation}
                      />
                    )}
                    {prototype.documentMetrics?.parser && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-text-secondary">
                          Pembaca dokumen
                        </span>
                        <Badge variant="info">
                          {prototype.documentMetrics.parser === "docling"
                            ? `Docling ${prototype.documentMetrics.parserVersion || ""}`.trim()
                            : "Parser teks bawaan"}
                        </Badge>
                      </div>
                    )}
                    {prototype.designGuidance?.skill === "ui-ux-pro-max" && (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-text-secondary">
                            Panduan desain
                          </span>
                          <Badge variant="success">UI UX Pro Max</Badge>
                        </div>
                        <p className="text-text-secondary">
                          {prototype.designGuidance.ruleIds.length} panduan UX
                          disertakan saat menyusun desain ini.
                        </p>
                      </div>
                    )}
                    {prototype.documentMetrics?.warnings?.map((warning, i) => (
                      <Alert
                        key={i}
                        variant="warning"
                        title="Catatan dokumen"
                        description={warning}
                      />
                    ))}
                    <div className="flex items-center justify-between">
                      <span className="text-text-secondary">
                        Flow Terdeteksi
                      </span>
                      <span className="font-semibold text-text-default">
                        {prototype.detectedFlowType}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-text-secondary">
                        Status Kuota Token
                      </span>
                      <Badge
                        variant={
                          prototype.tokenLimit?.hit ? "danger" : "success"
                        }
                      >
                        {prototype.tokenLimit?.hit
                          ? `Token Limit (${prototype.tokenLimit.events.length})`
                          : "Aman (Normal)"}
                      </Badge>
                    </div>
                    {prototype.tokenLimit?.hit && (
                      <Alert
                        variant="warning"
                        title="Indikator Token Limit Tercapai"
                        description={prototype.tokenLimit.events
                          .map(
                            (ev) =>
                              `[${ev.provider.toUpperCase()}] ${ev.reason}`,
                          )
                          .join(" • ")}
                      />
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-text-secondary">
                        Kepatuhan Token & DS
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-text-success">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {guardrail.passed
                          ? "100% Valid"
                          : `${guardrail.violations.length} Issue`}
                      </span>
                    </div>
                    {!guardrail.passed && (
                      <Alert
                        variant="warning"
                        title="Peringatan Guardrail"
                        description={guardrail.violations.join(" | ")}
                      />
                    )}
                    <div>
                      <p className="text-text-secondary mb-1.5">Alur / Step:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {prototype.screensList.map((s, idx) => (
                          <Badge key={idx} variant="primary">
                            {s}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                </Card>
              )}

              {prototype?.documentMetrics && (
                <Card
                  title="Parameter Pembacaan Dokumen"
                  subtitle="Bukti cakupan dokumen yang dibaca dan dipahami oleh model AI."
                >
                  <div className="flex flex-col gap-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-text-secondary">
                        Cakupan Dibaca
                      </span>
                      <Badge
                        variant={
                          prototype.documentMetrics.coveragePercent === 100
                            ? "success"
                            : "warning"
                        }
                      >
                        {prototype.documentMetrics.coveragePercent}% (
                        {prototype.documentMetrics.readMode === "full-context"
                          ? "Full Document"
                          : prototype.documentMetrics.readMode ===
                              "two-stage-deep-read"
                            ? "Deep Read (2-Stage)"
                            : prototype.documentMetrics.readMode ===
                                "chunked-synthesis"
                              ? `${prototype.documentMetrics.chunksProcessed} Chunks`
                              : "Fallback"}
                        )
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-text-secondary">
                        Karakter Dibaca
                      </span>
                      <span className="font-semibold text-text-default">
                        {prototype.documentMetrics.charsReadByModel.toLocaleString(
                          "id-ID",
                        )}{" "}
                        /{" "}
                        {prototype.documentMetrics.totalChars.toLocaleString(
                          "id-ID",
                        )}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-text-secondary">
                        Ukuran Dokumen
                      </span>
                      <span className="font-semibold text-text-default">
                        {prototype.documentMetrics.totalWords.toLocaleString(
                          "id-ID",
                        )}{" "}
                        kata • {prototype.documentMetrics.pageCount} halaman
                      </span>
                    </div>

                    {prototype.documentMetrics.extractedContext && (
                      <div className="pt-2 mt-1 border-t border-border-disable-secondary flex flex-col gap-2">
                        <div>
                          <p className="text-text-secondary font-semibold mb-0.5">
                            Tujuan Bisnis:
                          </p>
                          <p className="text-text-default leading-4">
                            {
                              prototype.documentMetrics.extractedContext
                                .businessGoal
                            }
                          </p>
                        </div>
                        {prototype.documentMetrics.extractedContext.actors
                          ?.length > 0 && (
                          <div>
                            <p className="text-text-secondary font-semibold mb-1">
                              Aktor / Roles:
                            </p>
                            <div className="flex flex-wrap gap-1">
                              {prototype.documentMetrics.extractedContext.actors.map(
                                (actor, i) => (
                                  <Badge key={i} variant="default">
                                    {actor}
                                  </Badge>
                                ),
                              )}
                            </div>
                          </div>
                        )}
                        {prototype.documentMetrics.extractedContext
                          .keyRequirements?.length > 0 && (
                          <div>
                            <p className="text-text-secondary font-semibold mb-1">
                              Requirement Utama yang Dipahami:
                            </p>
                            <ul className="list-disc pl-4 space-y-1 text-text-default">
                              {prototype.documentMetrics.extractedContext.keyRequirements.map(
                                (req, i) => (
                                  <li key={i}>{req}</li>
                                ),
                              )}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </Card>
              )}
            </div>
          )}

          {/* Right Panel */}
          <div
            className={[
              "flex min-w-0 flex-col gap-4 transition-all",
              showActionPanel ? "lg:col-span-8" : "lg:col-span-12",
            ].join(" ")}
          >
            {loading && !prototype ? (
              <GenerationProgressPanel
                mode="generate"
                active={loading}
                displayPercent={displayPercent}
                currentEvent={currentProgress}
                events={progressEvents}
                elapsedSeconds={elapsedSeconds}
              />
            ) : prototype ? (
              <>
                {loading && (
                  <GenerationProgressPanel
                    mode="generate"
                    active={loading}
                    displayPercent={displayPercent}
                    currentEvent={currentProgress}
                    events={progressEvents}
                    elapsedSeconds={elapsedSeconds}
                    compact
                  />
                )}
                {iterating && (
                  <GenerationProgressPanel
                    mode="iterate"
                    active={iterating}
                    displayPercent={displayPercent}
                    currentEvent={currentProgress}
                    events={progressEvents}
                    elapsedSeconds={elapsedSeconds}
                    compact
                  />
                )}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-default px-4 py-3 rounded-kin-lg border border-border-default">
                  <div>
                    <h2 className="text-sm font-bold text-text-default">
                      {prototype.projectTitle}
                    </h2>
                    <p className="text-xs text-text-secondary">
                      {prototype.project_metadata?.device_target === "mobile"
                        ? "Tampilan ponsel 390px"
                        : "Tampilan desktop responsif"}{" "}
                      · Komponen Design System KIN
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Button
                      variant={showActionPanel ? "tertiary" : "primary"}
                      size="sm"
                      onClick={() => {
                        setShowActionPanel((prev) => !prev);
                        setInputPanelExpanded(true);
                      }}
                      title={
                        showActionPanel
                          ? "Perluas tampilan preview"
                          : "Tampilkan panel aksi"
                      }
                    >
                      {showActionPanel ? (
                        <>
                          <PanelLeftClose className="w-3.5 h-3.5" /> Perluas
                        </>
                      ) : (
                        <>
                          <PanelLeftOpen className="w-3.5 h-3.5" /> Panel Aksi
                        </>
                      )}
                    </Button>
                    <Button
                      variant={
                        viewMode === "preview" ? "secondary" : "tertiary"
                      }
                      size="sm"
                      onClick={() => setViewMode("preview")}
                    >
                      <Eye className="w-3.5 h-3.5" /> Preview
                    </Button>
                    <Button
                      variant={viewMode === "code" ? "secondary" : "tertiary"}
                      size="sm"
                      onClick={() => setViewMode("code")}
                    >
                      <Code2 className="w-3.5 h-3.5" /> Kode React
                    </Button>
                    {viewMode === "preview" && (
                      <>
                        <Button
                          variant={
                            viewport === "auto" ? "secondary" : "tertiary"
                          }
                          size="sm"
                          onClick={() => setViewport("auto")}
                        >
                          Otomatis (
                          {prototype.project_metadata?.device_target ||
                            "mobile"}
                          )
                        </Button>
                        <Button
                          variant={
                            viewport === "desktop" ? "secondary" : "tertiary"
                          }
                          size="sm"
                          onClick={() => setViewport("desktop")}
                        >
                          <Monitor className="w-3.5 h-3.5" /> Desktop
                        </Button>
                        <Button
                          variant={
                            viewport === "mobile" ? "secondary" : "tertiary"
                          }
                          size="sm"
                          onClick={() => setViewport("mobile")}
                        >
                          <Smartphone className="w-3.5 h-3.5" /> Mobile
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {viewMode === "preview" ? (
                  prototype.document ? (
                    <PrototypeCanvas
                      document={prototype.document}
                      viewport={viewport === "auto" ? undefined : viewport}
                    />
                  ) : (
                    <DynamicCodeRenderer
                      tsxCode={prototype.tsxCode}
                      viewport={
                        viewport === "auto"
                          ? prototype.project_metadata?.device_target ||
                            "mobile"
                          : viewport
                      }
                    />
                  )
                ) : (
                  <Card
                    title="Generated React + Tailwind (.tsx)"
                    subtitle="Kode bersih menggunakan komponen Design System KIN, siap di-handover ke tim Frontend."
                    action={
                      <Button
                        variant="tertiary"
                        size="sm"
                        onClick={handleCopyCode}
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copied ? "Tersalin!" : "Copy Kode"}
                      </Button>
                    }
                  >
                    <pre className="p-4 bg-brand-secondary text-text-inverse rounded-kin-md text-xs overflow-x-auto max-h-[520px] leading-5">
                      <code>{prototype.tsxCode}</code>
                    </pre>
                  </Card>
                )}

                {/* PM Chat-to-Iterate */}
                <Card
                  title="Revisi Cepat (PM Chat-to-Iterate)"
                  subtitle={
                    showIteratePanel
                      ? 'Contoh: "Tambahkan opsi login via Google", "Ubah jadi 2 kolom", atau "Tambahkan tabel riwayat"'
                      : "Klik Buka untuk mengetik instruksi revisi cepat pada prototype."
                  }
                  action={
                    <Button
                      variant="tertiary"
                      size="sm"
                      onClick={() => setShowIteratePanel((prev) => !prev)}
                    >
                      {showIteratePanel ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" /> Tutup
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" /> Buka
                        </>
                      )}
                    </Button>
                  }
                >
                  {showIteratePanel ? (
                    <form onSubmit={handleIterate} className="flex gap-2">
                      <div className="flex-1">
                        <Input
                          placeholder="Ketik instruksi revisi layout atau fitur untuk prototype ini..."
                          value={iterationInput}
                          onChange={(e) => setIterationInput(e.target.value)}
                        />
                      </div>
                      <Button
                        type="submit"
                        variant="secondary"
                        disabled={iterating}
                      >
                        <Send className="w-4 h-4" />
                        {iterating ? "Merevisi..." : "Terapkan"}
                      </Button>
                    </form>
                  ) : null}
                </Card>
              </>
            ) : tokenLimitFailure ? (
              <Card
                title="Batas Penggunaan AI — Pratinjau Belum Dibuat"
                subtitle="Provider menolak permintaan pada tahap yang tercantum di bawah. Kuota gratis memiliki batas penggunaan."
                elevated
              >
                <div className="flex flex-col gap-4">
                  <Alert
                    variant="danger"
                    title="Permintaan AI Dibatasi"
                    description={tokenLimitFailure.message}
                  />
                  {tokenLimitFailure.tokenLimit?.events?.length ? (
                    <div className="flex flex-col gap-2 text-xs">
                      <p className="font-semibold text-text-secondary">
                        Riwayat Permintaan Gagal:
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {tokenLimitFailure.tokenLimit.events.map((ev, i) => (
                          <div
                            key={i}
                            className="p-2.5 rounded-kin-md bg-surface-secondary border border-border-disable-secondary flex items-center justify-between gap-2"
                          >
                            <Badge variant="danger">
                              {ev.provider.toUpperCase()} • {ev.modelId}
                            </Badge>
                            <span className="text-text-secondary text-right">
                              {ev.stage &&
                                `Tahap: ${{ prepare: "Persiapan teks", generate: "Pembuatan rancangan", validate: "Validasi kebutuhan", repair: "Perbaikan rancangan", revise: "Revisi" }[ev.stage]}. `}
                              {ev.reason}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              </Card>
            ) : (
              <PreviewEmptyState
                onUseExample={handleUseExamplePrompt}
                disabled={isBusy}
              />
            )}
          </div>
        </div>
      </main>

      <Modal
        open={showRegistry}
        onClose={() => setShowRegistry(false)}
        title="Daftar design system"
        size="xl"
      >
        <div className="flex flex-col gap-5">
          <div>
            <p className="text-sm font-semibold text-text-default">
              Design System KIN
            </p>
            <p className="mt-1 text-sm leading-6 text-text-secondary">
              Komponen dan fondasi visual yang digunakan untuk menyusun
              pratinjau aplikasi.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge variant="primary">
                {registry.components.length} komponen
              </Badge>
              <Badge variant="default">
                {registry.foundation.colorVariables} token warna
              </Badge>
              <Badge variant="default">
                {registry.foundation.fonts.join(" & ")}
              </Badge>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {registry.components.map((comp) => (
              <div
                key={comp.id}
                className="p-3 rounded-kin-md border border-border-disable-secondary bg-surface-secondary"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-text-default">
                    {comp.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant={
                        comp.source === "flowbite-mcp" ? "info" : "warning"
                      }
                    >
                      {comp.source === "flowbite-mcp"
                        ? "Flowbite"
                        : "KIN Fallback"}
                    </Badge>
                    <Badge variant="primary">{comp.category}</Badge>
                  </div>
                </div>
                <p className="text-xs text-text-secondary mt-1.5">
                  {comp.whenToUse}
                </p>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      <HowToUseModal
        open={showHowToUse}
        activeTab={howToUseTab}
        onTabChange={setHowToUseTab}
        onClose={() => setShowHowToUse(false)}
        onOpenApiKey={() => {
          setApiKeyFeedback(null);
          setShowApiModal(true);
        }}
      />

      <Modal
        open={showApiModal}
        onClose={() => setShowApiModal(false)}
        title="Pengaturan API Key"
      >
        <form onSubmit={handleSaveApiKey} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="api-provider" className="text-sm font-semibold">
              Provider AI
            </label>
            <select
              id="api-provider"
              value={selectedProvider}
              onChange={(event) =>
                selectProvider(event.target.value as AiProvider)
              }
              className="h-12 px-3 border border-border-default rounded-kin-md bg-surface-default"
            >
              <option value="groq">Groq</option>
              <option value="openrouter">OpenRouter</option>
            </select>
          </div>
          {keyStatus && (
            <div className="p-3 rounded-kin-md bg-surface-secondary border border-border-disable-secondary text-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-text-default">
                  {providerLabel} API Key
                </span>
                <Badge
                  variant={
                    keyStatus[selectedProvider]?.configured
                      ? "success"
                      : "default"
                  }
                >
                  {keyStatus[selectedProvider]?.configured ? "Aktif" : "Kosong"}
                </Badge>
              </div>
              <p className="font-mono text-[11px] text-text-secondary">
                {keyStatus[selectedProvider]?.masked || "Belum diset"}
              </p>
            </div>
          )}

          <Input
            label={`Masukkan ${providerLabel} API Key`}
            type="password"
            placeholder={
              selectedProvider === "openrouter" ? "sk-or-v1-..." : "gsk_..."
            }
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            helperText={`Key diverifikasi ke ${providerLabel} dan aktif setelah disimpan.`}
            required
          />

          <a
            href={
              selectedProvider === "openrouter"
                ? "https://openrouter.ai/settings/keys"
                : "https://console.groq.com/keys"
            }
            target="_blank"
            rel="noreferrer"
            className="text-sm text-text-info underline"
          >
            Buat API key {providerLabel}
          </a>
          {apiKeyFeedback && (
            <Alert
              variant={apiKeyFeedback.type}
              title={
                apiKeyFeedback.type === "success"
                  ? "Berhasil Dipasang"
                  : "Gagal"
              }
              description={apiKeyFeedback.message}
            />
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="tertiary"
              onClick={() => setShowApiModal(false)}
            >
              Tutup
            </Button>
            <Button type="submit" variant="primary" disabled={savingApiKey}>
              {savingApiKey ? "Memverifikasi..." : "Verifikasi & Pasang"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={showModelsModal}
        onClose={() => setShowModelsModal(false)}
        title="Pengaturan model AI"
        footer={
          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowModelsModal(false)}
          >
            Selesai
          </Button>
        }
      >
        <div className="flex flex-col gap-4 max-h-[65vh] overflow-y-auto pr-1">
          <p className="text-xs text-text-secondary">
            Model yang dimatikan (OFF) tidak akan muncul di dropdown dan tidak
            akan dipakai saat <strong>auto-failover</strong>.
          </p>

          {(["groq", "openrouter"] as const).map((prov) => {
            const groupModels = modelsList.filter((m) => m.provider === prov);
            if (groupModels.length === 0) return null;
            const allEnabled = groupModels.every(
              (m) => !disabledModels.includes(m.id),
            );
            return (
              <div
                key={prov}
                className="flex flex-col gap-2 p-3 rounded-kin-md bg-surface-secondary border border-border-disable-secondary"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-text-default uppercase">
                    {PROVIDER_LABELS[prov]} Models
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleProviderAll(prov, !allEnabled)}
                      className="text-[11px] font-semibold text-text-info hover:underline cursor-pointer"
                    >
                      {allEnabled ? "Matikan Semua" : "Nyalakan Semua"}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  {groupModels.map((m) => {
                    const isEnabled = !disabledModels.includes(m.id);
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-3 p-2 rounded-kin-sm bg-surface-default border border-border-disable-secondary"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-text-default truncate">
                            {m.label}
                          </p>
                          <p className="text-[11px] text-text-secondary truncate">
                            {m.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isEnabled}
                          onClick={() => handleToggleModel(m.id, isEnabled)}
                          className="w-12 h-11 flex items-center shrink-0 cursor-pointer rounded-kin-md"
                          aria-label={`Toggle ${m.label}`}
                        >
                          <span
                            className={`w-12 h-6 rounded-kin-full transition-colors motion-reduce:transition-none p-0.5 flex items-center ${isEnabled ? "bg-fill-success justify-end" : "bg-border-default justify-start"}`}
                          >
                            <span className="w-5 h-5 rounded-kin-full bg-surface-default shadow-xs" />
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}
