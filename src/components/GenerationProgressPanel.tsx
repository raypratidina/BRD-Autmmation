"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  FileText,
  Layers,
  Loader2,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Badge, Button, Card, ProgressBar } from "@/components/ds";
import type { GenerationProgressEvent, GenerationStageId } from "@/lib/types";

interface GenerationProgressPanelProps {
  mode: "generate" | "iterate";
  active: boolean;
  displayPercent: number;
  currentEvent: GenerationProgressEvent | null;
  events: GenerationProgressEvent[];
  elapsedSeconds: number;
  compact?: boolean;
  previewAvailable?: boolean;
  onCancel?: () => void;
}

const STAGES: Array<{
  id: GenerationStageId;
  shortLabel: string;
  generateLabel: string;
  iterateLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "parse",
    shortLabel: "1. Input",
    generateLabel: "Baca Document",
    iterateLabel: "Baca Revisi",
    icon: FileText,
  },
  {
    id: "prepare",
    shortLabel: "2. Konteks",
    generateLabel: "Sintesis Document",
    iterateLabel: "Siapkan Konteks",
    icon: Layers,
  },
  {
    id: "generate",
    shortLabel: "3. AI Codegen",
    generateLabel: "Generate AI",
    iterateLabel: "Revisi AI",
    icon: Cpu,
  },
  {
    id: "guardrail",
    shortLabel: "4. Guardrail",
    generateLabel: "Validasi DS",
    iterateLabel: "Validasi DS",
    icon: ShieldCheck,
  },
  {
    id: "render",
    shortLabel: "5. Output",
    generateLabel: "Render UI",
    iterateLabel: "Render UI",
    icon: Sparkles,
  },
];

const STAGE_ORDER: Record<GenerationStageId, number> = {
  parse: 0,
  prepare: 1,
  generate: 2,
  guardrail: 3,
  render: 4,
};

function formatElapsed(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function GenerationProgressPanel({
  mode,
  active,
  displayPercent,
  currentEvent,
  events,
  elapsedSeconds,
  compact = false,
  previewAvailable = false,
  onCancel,
}: GenerationProgressPanelProps) {
  const [now, setNow] = React.useState(() => Date.now());
  const waitUntil = active ? currentEvent?.wait?.until : undefined;
  React.useEffect(() => {
    if (!waitUntil) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waitUntil]);
  const waitSeconds = waitUntil
    ? Math.max(0, Math.ceil((waitUntil - now) / 1000))
    : 0;
  const work = currentEvent?.work;
  const currentStage = currentEvent?.stage ?? "parse";
  const currentIdx = STAGE_ORDER[currentStage];
  const isError = currentEvent?.status === "error";
  const isWarning = currentEvent?.status === "warning";
  const isComplete = !active && displayPercent >= 100 && !isError;

  const barVariant = isError ? "danger" : isComplete ? "success" : "primary";

  const getStageState = (stageId: GenerationStageId) => {
    const idx = STAGE_ORDER[stageId];
    if (isError && idx === currentIdx) return "error";
    if (isComplete || idx < currentIdx) return "done";
    if (idx === currentIdx) {
      if (currentEvent?.status === "done") return "done";
      if (currentEvent?.status === "warning") return "warning";
      return "active";
    }
    return "pending";
  };

  return (
    <Card
      elevated
      className={compact ? "border-brand-secondary/30" : ""}
      title={
        mode === "generate"
          ? isComplete
            ? "Proses Generate Selesai"
            : isError
              ? "Proses Generate Terhenti"
              : previewAvailable
                ? "Pratinjau tersedia, proses masih berjalan"
                : "Sistem sedang memproses dokumen"
          : isComplete
            ? "Revisi Selesai Diterapkan"
            : isError
              ? "Revisi Terhenti"
              : "Sistem Sedang Menerapkan Revisi..."
      }
      subtitle={
        currentEvent?.detail ||
        "Menyiapkan pipeline Foundation Figma KIN + komponen Flowbite-first..."
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          {active && onCancel && (
            <Button
              variant="secondary"
              size="sm"
              className="min-h-11"
              onClick={onCancel}
            >
              Hentikan proses
            </Button>
          )}
          <Badge
            variant={
              isError
                ? "danger"
                : isWarning
                  ? "warning"
                  : isComplete
                    ? "success"
                    : "info"
            }
          >
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {formatElapsed(elapsedSeconds)}
            </span>
          </Badge>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {(work || previewAvailable) && (
          <div role="status" className="text-sm text-text-secondary space-y-1">
            {work && (
              <p>
                {work.phase === "generation"
                  ? "Penyusunan rancangan"
                  : "Pemeriksaan kelengkapan"}
                : {work.completed} dari {work.total} bagian selesai.
              </p>
            )}
            {previewAvailable && active && (
              <p>
                Pratinjau sementara dapat ditinjau. Hasil akhir menunggu seluruh
                proses selesai.
              </p>
            )}
            {previewAvailable && !active && isError && (
              <p>
                Proses telah berhenti. Pratinjau terakhir tetap tersedia dan
                belum dinyatakan lengkap.
              </p>
            )}
          </div>
        )}
        {waitUntil && (
          <div className="rounded-kin-md border border-border-warning bg-surface-warning p-3 text-sm text-text-default">
            <p className="font-semibold" role="timer" aria-live="off">
              {waitSeconds > 0
                ? `Jeda kuota: permintaan berikutnya dalam sekitar ${waitSeconds} detik`
                : "Melanjutkan antrean permintaan…"}
            </p>
            <p className="mt-1 text-text-secondary">
              Jeda ini berlaku untuk satu permintaan. Setiap bagian dapat
              membutuhkan jeda tambahan. Menunggu tidak menggunakan token AI.
            </p>
          </div>
        )}
        {/* Main Flowbite-KIN ProgressBar */}
        <ProgressBar
          value={displayPercent}
          label={currentEvent?.label || "Memulai proses..."}
          size={compact ? "md" : "lg"}
          variant={barVariant}
          animated={active}
        />
        <p className="text-xs text-text-secondary">
          Persentase menunjukkan tahapan yang selesai, bukan perkiraan waktu.
          Angka tetap selama menunggu atau memproses satu bagian.
        </p>

        {/* 5-Stage Visual Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {STAGES.map((stage) => {
            const state = getStageState(stage.id);
            const StageIcon = stage.icon;
            const title =
              mode === "generate" ? stage.generateLabel : stage.iterateLabel;

            return (
              <div
                key={stage.id}
                className={[
                  "p-2.5 rounded-kin-md border transition-all flex items-center gap-2",
                  state === "done"
                    ? "bg-surface-success border-border-success/30 text-text-default"
                    : state === "active"
                      ? "bg-brand-primary/20 border-border-warning text-text-default shadow-xs"
                      : state === "warning"
                        ? "bg-surface-warning border-border-warning text-text-default"
                        : state === "error"
                          ? "bg-surface-danger border-border-danger/40 text-text-danger"
                          : "bg-surface-secondary border-border-disable-secondary text-text-disable",
                ].join(" ")}
              >
                <div className="shrink-0">
                  {state === "done" ? (
                    <CheckCircle2 className="w-4 h-4 text-text-success" />
                  ) : state === "active" ? (
                    <Loader2 className="w-4 h-4 text-text-default animate-spin" />
                  ) : state === "warning" ? (
                    <AlertTriangle className="w-4 h-4 text-text-default" />
                  ) : state === "error" ? (
                    <XCircle className="w-4 h-4 text-text-danger" />
                  ) : (
                    <StageIcon className="w-4 h-4 text-text-disable" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide opacity-75 truncate">
                    {stage.shortLabel}
                  </p>
                  <p className="text-xs font-bold truncate">{title}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Live System Activity Log */}
        {!compact && events.length > 0 && (
          <div className="rounded-kin-md bg-surface-secondary border border-border-disable-secondary p-3">
            <p className="text-[11px] font-bold text-text-secondary uppercase tracking-wide mb-2">
              Log Aktivitas Sistem (Real-Time)
            </p>
            <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {events.map((ev, i) => {
                const isLatest = i === events.length - 1;
                return (
                  <li
                    key={`${ev.stage}-${i}`}
                    className="flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <span
                        className={[
                          "w-1.5 h-1.5 rounded-kin-full mt-1.5 shrink-0",
                          ev.status === "error"
                            ? "bg-fill-danger"
                            : ev.status === "warning"
                              ? "bg-brand-primary-active"
                              : ev.status === "done"
                                ? "bg-fill-success"
                                : "bg-brand-secondary",
                        ].join(" ")}
                      />
                      <span
                        className={[
                          "leading-4",
                          isLatest
                            ? "font-semibold text-text-default"
                            : "text-text-secondary",
                        ].join(" ")}
                      >
                        {ev.label}
                        {ev.detail ? ` — ${ev.detail}` : ""}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-text-disable shrink-0 tabular-nums">
                      {ev.percent}%
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
