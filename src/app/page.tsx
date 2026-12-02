"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  FileText,
  KeyRound,
  Layers,
  Monitor,
  Send,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Upload,
} from "lucide-react";
import { Alert, Badge, Button, Card, Input, Modal } from "@/components/ds";
import { DynamicCodeRenderer } from "@/components/DynamicCodeRenderer";
import registry from "@/design-system/component-registry.json";
import { AVAILABLE_MODELS, type AiModelId, type ModelOption } from "@/lib/models";
import type { GeneratedPrototype, GuardrailReport, TokenLimitInfo } from "@/lib/types";

const SAMPLE_BRD = `# Flow Registrasi & Verifikasi OTP Nasabah

Dokumen kebutuhan bisnis untuk proses onboarding nasabah baru melalui verifikasi nomor HP dan OTP.

## Alur Bisnis
1. Langkah 1: Nasabah mengisi Nama Lengkap, Email, dan Nomor HP, lalu menekan "Kirim Kode OTP".
2. Langkah 2: Nasabah memasukkan 6-digit kode OTP dengan opsi kirim ulang kode dan tombol verifikasi.
3. Langkah 3: Setelah verifikasi berhasil, tampilkan ringkasan akun aktif dan tombol mulai eksplorasi layanan.`;

export default function HomePage() {
  const [brdText, setBrdText] = useState(SAMPLE_BRD);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [modelsList, setModelsList] = useState<ModelOption[]>(AVAILABLE_MODELS);
  const [disabledModels, setDisabledModels] = useState<string[]>([]);
  const [showModelsModal, setShowModelsModal] = useState(false);
  const [selectedModel, setSelectedModel] = useState<AiModelId>(AVAILABLE_MODELS[0].id);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [prototype, setPrototype] = useState<GeneratedPrototype | null>(null);
  const [guardrail, setGuardrail] = useState<GuardrailReport | null>(null);
  const [tokenLimitFailure, setTokenLimitFailure] = useState<{
    message: string;
    tokenLimit?: TokenLimitInfo;
  } | null>(null);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [viewMode, setViewMode] = useState<"preview" | "code">("preview");

  const [iterationInput, setIterationInput] = useState("");
  const [iterating, setIterating] = useState(false);
  const [showRegistry, setShowRegistry] = useState(false);
  const [copied, setCopied] = useState(false);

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
  } | null>(null);

  useEffect(() => {
    fetch("/api/settings/api-key")
      .then((r) => r.json())
      .then((d) => {
        if (d?.groq) setKeyStatus(d);
      })
      .catch(() => {});

    fetch("/api/models")
      .then((r) => r.json())
      .then((d) => {
        const fetchedModels: ModelOption[] =
          Array.isArray(d?.models) && d.models.length > 0 ? d.models : AVAILABLE_MODELS;
        const disabled: string[] = Array.isArray(d?.disabledModels) ? d.disabledModels : [];
        setModelsList(fetchedModels);
        setDisabledModels(disabled);
        const firstEnabled = fetchedModels.find((m) => !disabled.includes(m.id));
        if (firstEnabled && disabled.includes(selectedModel)) {
          setSelectedModel(firstEnabled.id);
        }
      })
      .catch(() => {});
  }, []);

  const enabledModels = modelsList.filter((m) => !disabledModels.includes(m.id));

  const handleToggleModel = async (modelId: string, currentlyEnabled: boolean) => {
    const nextDisabled = currentlyEnabled
      ? Array.from(new Set([...disabledModels, modelId]))
      : disabledModels.filter((id) => id !== modelId);

    setDisabledModels(nextDisabled);
    if (currentlyEnabled && selectedModel === modelId) {
      const nextActive = modelsList.find((m) => !nextDisabled.includes(m.id));
      if (nextActive) setSelectedModel(nextActive.id);
    }

    await fetch("/api/settings/models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ disabledModels: nextDisabled }),
    }).catch(() => {});
  };

  const handleToggleProviderAll = async (provider: "groq", enable: boolean) => {
    const providerIds = modelsList.filter((m) => m.provider === provider).map((m) => m.id);
    const nextDisabled = enable
      ? disabledModels.filter((id) => !providerIds.includes(id))
      : Array.from(new Set([...disabledModels, ...providerIds]));

    setDisabledModels(nextDisabled);
    if (!enable && providerIds.includes(selectedModel)) {
      const nextActive = modelsList.find((m) => !nextDisabled.includes(m.id));
      if (nextActive) setSelectedModel(nextActive.id);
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
        body: JSON.stringify({ apiKey: apiKeyInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memasang API key");
      setKeyStatus({ groq: data.groq });
      setApiKeyInput("");
      setApiKeyFeedback({
        type: "success",
        message: `API Key ${String(data.provider).toUpperCase()} (${data.masked}) terverifikasi & langsung aktif!`,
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

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    setTokenLimitFailure(null);
    try {
      let res: Response;
      if (selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        formData.append("model", selectedModel);
        res = await fetch("/api/parse-brd", { method: "POST", body: formData });
      } else {
        res = await fetch("/api/parse-brd", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: brdText,
            fileName: "sample-onboarding-brd.md",
            model: selectedModel,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        if (data.tokenLimit) {
          setPrototype(null);
          setGuardrail(null);
          setTokenLimitFailure({
            message: data.error || "Token limit tercapai pada seluruh model AI.",
            tokenLimit: data.tokenLimit,
          });
          return;
        }
        throw new Error(data.error || "Gagal memproses BRD");
      }
      setPrototype(data.prototype);
      setGuardrail(data.guardrail);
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
    try {
      const res = await fetch("/api/iterate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prototype,
          instruction: iterationInput,
          model: selectedModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.tokenLimit) {
          setTokenLimitFailure({
            message: data.error || "Token limit tercapai saat menerapkan revisi.",
            tokenLimit: data.tokenLimit,
          });
          return;
        }
        throw new Error(data.error || "Gagal menerapkan revisi");
      }
      setPrototype(data.prototype);
      setGuardrail(data.guardrail);
      setIterationInput("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal revisi");
    } finally {
      setIterating(false);
    }
  };

  const handleCopyCode = async () => {
    if (!prototype?.tsxCode) return;
    await navigator.clipboard.writeText(prototype.tsxCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Portal Bar */}
      <header className="bg-surface-default border-b border-border-default px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-kin-md bg-brand-primary text-text-default font-bold text-sm flex items-center justify-center shadow-xs">
            KIN
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-text-default">
                KIN Design Automator
              </h1>
              <Badge variant="success">Dynamic React Codegen</Badge>
            </div>
            <p className="text-xs text-text-secondary">
              Portal Bisnis & PM — Generate Prototype Dinamis (React + Tailwind) dari BRD (.pdf / .md)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => setShowModelsModal(true)}
          >
            <SlidersHorizontal className="w-4 h-4" />
            Model ({enabledModels.length}/{modelsList.length} On)
          </Button>
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => {
              setApiKeyFeedback(null);
              setShowApiModal(true);
            }}
          >
            <KeyRound className="w-4 h-4" />
            API Key
            {keyStatus && (
              <Badge variant={keyStatus.groq.configured ? "success" : "warning"}>
                {keyStatus.groq.configured ? "Groq Aktif" : "Belum diset"}
              </Badge>
            )}
          </Button>
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => setShowRegistry((prev) => !prev)}
          >
            <Layers className="w-4 h-4" />
            {showRegistry ? "Tutup Registry" : `Design System (${registry.components.length})`}
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 flex flex-col gap-6">
        {showRegistry && (
          <Card
            title="Design System KIN — Snapshot Registry"
            subtitle={`Synced dari Figma FileKey: ${registry.figmaFileKey} (mengecualikan halaman: ${registry.excludedPages.join(", ")})`}
            elevated
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {registry.components.map((comp) => (
                <div
                  key={comp.id}
                  className="p-3 rounded-kin-md border border-border-disable-secondary bg-surface-secondary"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-text-default">
                      {comp.name}
                    </span>
                    <Badge variant="primary">{comp.category}</Badge>
                  </div>
                  <p className="text-xs text-text-secondary mt-1.5">{comp.whenToUse}</p>
                </div>
              ))}
            </div>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            <Card
              title="1. Input Business Requirement"
              subtitle="Upload file .pdf / .md atau ubah teks BRD di bawah (bisa non-dashboard)."
              elevated
            >
              <div className="flex flex-col gap-3.5">
                <label className="flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-border-default rounded-kin-md bg-surface-secondary hover:border-brand-secondary cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-text-secondary" />
                  <span className="text-xs font-semibold text-text-default">
                    {selectedFile ? selectedFile.name : "Pilih file BRD (.pdf / .md)"}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.md,.txt"
                    className="hidden"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                </label>

                {selectedFile && (
                  <button
                    onClick={() => setSelectedFile(null)}
                    className="text-xs text-text-danger text-left hover:underline cursor-pointer"
                  >
                    Hapus file & gunakan teks editor
                  </button>
                )}

                {!selectedFile && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" /> Konten BRD (Markdown)
                    </span>
                    <textarea
                      rows={10}
                      value={brdText}
                      onChange={(e) => setBrdText(e.target.value)}
                      className="w-full p-3 text-xs font-mono bg-surface-default border border-border-default rounded-kin-md text-text-default outline-none focus:border-brand-secondary"
                    />
                  </div>
                )}

                {error && <Alert variant="danger" title="Error" description={error} />}

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="groq-model-select"
                    className="text-xs font-semibold text-text-secondary"
                  >
                    Model AI (Groq)
                  </label>
                  <select
                    id="groq-model-select"
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value as AiModelId)}
                    className="h-10 px-3 text-xs font-semibold text-text-default bg-surface-default border border-border-default rounded-kin-md outline-none focus:border-brand-secondary cursor-pointer"
                  >
                    {enabledModels.length === 0 ? (
                      <option value="">Semua model OFF — nyalakan di menu Model</option>
                    ) : (
                      enabledModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} — {m.description}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <Button
                  variant="primary"
                  size="lg"
                  onClick={handleGenerate}
                  disabled={loading}
                  className="w-full"
                >
                  <Sparkles className="w-4 h-4" />
                  {loading ? "Groq sedang merancang UI..." : "Generate Prototype"}
                </Button>
              </div>
            </Card>

            {prototype && guardrail && (
              <Card
                title="2. Hasil Analisis & Guardrail"
                subtitle={prototype.summary}
              >
                <div className="flex flex-col gap-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-text-secondary">Mode Engine</span>
                    <Badge variant="info">
                      {`Groq (${prototype.modelUsed || "LLM"})`}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-text-secondary">Flow Terdeteksi</span>
                    <span className="font-semibold text-text-default">
                      {prototype.detectedFlowType}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-text-secondary">Status Kuota Token</span>
                    <Badge variant={prototype.tokenLimit?.hit ? "danger" : "success"}>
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
                        .map((ev) => `[${ev.provider.toUpperCase()}] ${ev.reason}`)
                        .join(" • ")}
                    />
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-text-secondary">Kepatuhan Token & DS</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-text-success">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {guardrail.passed ? "100% Valid" : `${guardrail.violations.length} Issue`}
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
                    <span className="text-text-secondary">Cakupan Dibaca</span>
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
                        : prototype.documentMetrics.readMode === "two-stage-deep-read"
                        ? "Deep Read (2-Stage)"
                        : prototype.documentMetrics.readMode === "chunked-synthesis"
                        ? `${prototype.documentMetrics.chunksProcessed} Chunks`
                        : "Fallback"}
                      )
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-text-secondary">Karakter Dibaca</span>
                    <span className="font-semibold text-text-default">
                      {prototype.documentMetrics.charsReadByModel.toLocaleString("id-ID")} /{" "}
                      {prototype.documentMetrics.totalChars.toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-text-secondary">Ukuran Dokumen</span>
                    <span className="font-semibold text-text-default">
                      {prototype.documentMetrics.totalWords.toLocaleString("id-ID")} kata •{" "}
                      {prototype.documentMetrics.pageCount} halaman
                    </span>
                  </div>

                  {prototype.documentMetrics.extractedContext && (
                    <div className="pt-2 mt-1 border-t border-border-disable-secondary flex flex-col gap-2">
                      <div>
                        <p className="text-text-secondary font-semibold mb-0.5">
                          Tujuan Bisnis:
                        </p>
                        <p className="text-text-default leading-4">
                          {prototype.documentMetrics.extractedContext.businessGoal}
                        </p>
                      </div>
                      {prototype.documentMetrics.extractedContext.actors?.length > 0 && (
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
                              )
                            )}
                          </div>
                        </div>
                      )}
                      {prototype.documentMetrics.extractedContext.keyRequirements?.length >
                        0 && (
                        <div>
                          <p className="text-text-secondary font-semibold mb-1">
                            Requirement Utama yang Dipahami:
                          </p>
                          <ul className="list-disc pl-4 space-y-1 text-text-default">
                            {prototype.documentMetrics.extractedContext.keyRequirements.map(
                              (req, i) => (
                                <li key={i}>{req}</li>
                              )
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

          {/* Right Panel */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            {prototype ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-default px-4 py-3 rounded-kin-lg border border-border-default">
                  <div>
                    <h2 className="text-sm font-bold text-text-default">
                      3. {prototype.projectTitle}
                    </h2>
                    <p className="text-xs text-text-secondary">
                      Layout & interaksi di-generate dinamis oleh {prototype.generatedBy.toUpperCase()} menggunakan komponen Design System KIN.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Button
                      variant={viewMode === "preview" ? "secondary" : "tertiary"}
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
                          variant={viewport === "desktop" ? "secondary" : "tertiary"}
                          size="sm"
                          onClick={() => setViewport("desktop")}
                        >
                          <Monitor className="w-3.5 h-3.5" /> Desktop
                        </Button>
                        <Button
                          variant={viewport === "mobile" ? "secondary" : "tertiary"}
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
                  <DynamicCodeRenderer tsxCode={prototype.tsxCode} viewport={viewport} />
                ) : (
                  <Card
                    title="Generated React + Tailwind (.tsx)"
                    subtitle="Kode bersih menggunakan komponen Design System KIN, siap di-handover ke tim Frontend."
                    action={
                      <Button variant="tertiary" size="sm" onClick={handleCopyCode}>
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
                  subtitle='Contoh: "Tambahkan opsi login via Google", "Ubah jadi 2 kolom", atau "Tambahkan tabel riwayat"'
                >
                  <form onSubmit={handleIterate} className="flex gap-2">
                    <div className="flex-1">
                      <Input
                        placeholder="Ketik instruksi revisi layout atau fitur untuk prototype ini..."
                        value={iterationInput}
                        onChange={(e) => setIterationInput(e.target.value)}
                      />
                    </div>
                    <Button type="submit" variant="secondary" disabled={iterating}>
                      <Send className="w-4 h-4" />
                      {iterating ? "Merevisi..." : "Terapkan"}
                    </Button>
                  </form>
                </Card>
              </>
            ) : tokenLimitFailure ? (
              <Card
                title="Token Limit Tercapai — Design Tidak Di-generate"
                subtitle="Sistem sudah mencoba semua model AI yang tersedia namun seluruhnya mencapai batas token/kuota."
                elevated
              >
                <div className="flex flex-col gap-4">
                  <Alert
                    variant="danger"
                    title="Automation Dihentikan (Token Limit)"
                    description={tokenLimitFailure.message}
                  />
                  {tokenLimitFailure.tokenLimit?.events?.length ? (
                    <div className="flex flex-col gap-2 text-xs">
                      <p className="font-semibold text-text-secondary">
                        Riwayat Percobaan Model:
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
              <Card className="py-16 text-center">
                <div className="max-w-md mx-auto flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-kin-lg bg-brand-primary/20 flex items-center justify-center">
                    <Sparkles className="w-6 h-6 text-text-default" />
                  </div>
                  <h3 className="text-base font-bold text-text-default">
                    Siap Generate Prototype Dinamis dari BRD
                  </h3>
                  <p className="text-xs text-text-secondary leading-5">
                    Upload dokumen <strong>.pdf</strong> atau <strong>.md</strong> di panel kiri, lalu klik{" "}
                    <strong>Generate Prototype</strong>. Groq akan menyesuaikan layout (Auth/OTP, Wizard, Catalog, Detail, atau Dashboard) sesuai isi BRD menggunakan{" "}
                    <strong>Design System KIN (Tailwind)</strong>.
                  </p>
                </div>
              </Card>
            )}
          </div>
        </div>
      </main>

      <Modal
        open={showApiModal}
        onClose={() => setShowApiModal(false)}
        title="Pengaturan Groq API Key"
      >
        <form onSubmit={handleSaveApiKey} className="flex flex-col gap-4">
          {keyStatus && (
            <div className="p-3 rounded-kin-md bg-surface-secondary border border-border-disable-secondary text-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-text-default">Groq API Key</span>
                <Badge variant={keyStatus.groq.configured ? "success" : "default"}>
                  {keyStatus.groq.configured ? "Aktif" : "Kosong"}
                </Badge>
              </div>
              <p className="font-mono text-[11px] text-text-secondary">
                {keyStatus.groq.masked || "Belum diset"}
              </p>
            </div>
          )}

          <Input
            label="Masukkan Groq API Key Baru"
            type="password"
            placeholder="Tempel gsk_... di sini"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            helperText="Key akan diverifikasi langsung ke server Groq, disimpan ke .env.local, dan aktif seketika tanpa restart."
            required
          />

          {apiKeyFeedback && (
            <Alert
              variant={apiKeyFeedback.type}
              title={apiKeyFeedback.type === "success" ? "Berhasil Dipasang" : "Gagal"}
              description={apiKeyFeedback.message}
            />
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="tertiary" onClick={() => setShowApiModal(false)}>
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
        title="Kelola Model AI (On / Off)"
        footer={
          <Button variant="primary" size="sm" onClick={() => setShowModelsModal(false)}>
            Selesai
          </Button>
        }
      >
        <div className="flex flex-col gap-4 max-h-[65vh] overflow-y-auto pr-1">
          <p className="text-xs text-text-secondary">
            Model yang dimatikan (OFF) tidak akan muncul di dropdown dan tidak akan dipakai saat{" "}
            <strong>auto-failover</strong>.
          </p>

          {(["groq"] as const).map((prov) => {
            const groupModels = modelsList.filter((m) => m.provider === prov);
            if (groupModels.length === 0) return null;
            const allEnabled = groupModels.every((m) => !disabledModels.includes(m.id));
            return (
              <div
                key={prov}
                className="flex flex-col gap-2 p-3 rounded-kin-md bg-surface-secondary border border-border-disable-secondary"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-text-default uppercase">
                    Groq Models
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
                          onClick={() => handleToggleModel(m.id, isEnabled)}
                          className={[
                            "w-12 h-6 rounded-kin-full transition-colors p-0.5 flex items-center shrink-0 cursor-pointer",
                            isEnabled ? "bg-fill-success justify-end" : "bg-border-default justify-start",
                          ].join(" ")}
                          aria-label={`Toggle ${m.label}`}
                        >
                          <span className="w-5 h-5 rounded-kin-full bg-surface-default shadow-xs" />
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
