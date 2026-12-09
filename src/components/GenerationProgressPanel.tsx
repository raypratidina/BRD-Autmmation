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
  Square,
  XCircle,
} from "lucide-react";
import { Badge, Button, Card, ProgressBar } from "@/components/ds";
import type { GenerationProgressEvent, GenerationStageId } from "@/lib/types";

interface GenerationProgressPanelProps {
  active: boolean;
  displayPercent: number;
  currentEvent: GenerationProgressEvent | null;
  elapsedSeconds: number;
  compact?: boolean;
  previewAvailable?: boolean;
  onCancel?: () => void;
}

const STAGES: Array<{
  id: GenerationStageId;
  shortLabel: string;
  generateLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "parse",
    shortLabel: "1. Input",
    generateLabel: "Baca Document",
    icon: FileText,
  },
  {
    id: "prepare",
    shortLabel: "2. Konteks",
    generateLabel: "Sintesis Document",
    icon: Layers,
  },
  {
    id: "generate",
    shortLabel: "3. AI Codegen",
    generateLabel: "Generate AI",
    icon: Cpu,
  },
  {
    id: "guardrail",
    shortLabel: "4. Guardrail",
    generateLabel: "Validasi DS",
    icon: ShieldCheck,
  },
  {
    id: "render",
    shortLabel: "5. Output",
    generateLabel: "Render UI",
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
  active,
  displayPercent,
  currentEvent,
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
      title={
        <span aria-live="polite" aria-atomic="true">
          {isComplete
            ? "Proses selesai"
            : isError
              ? "Proses Generate Terhenti"
              : work
                ? `Proses: ${work.completed} dari ${work.total} bagian selesai`
                : "Memproses dokumen…"}
        </span>
      }
      action={
        <div className="flex items-center gap-2">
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
          {active && onCancel && (
            <Button
              variant="danger"
              size="sm"
              style={{ height: 24, minHeight: 24 }}
              onClick={onCancel}
            >
              <Square
                className="h-3 w-3 shrink-0"
                fill="currentColor"
                strokeWidth={0}
                aria-hidden="true"
              />
              Hentikan proses
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {isError && (
          <div className="space-y-2 text-sm">
            <p role="alert" className="text-text-danger">
              {currentEvent?.detail || "Proses dihentikan."}
            </p>
            {previewAvailable && (
              <p className="text-text-secondary">
                Pratinjau terakhir tetap tersedia.
              </p>
            )}
          </div>
        )}
        {waitUntil && (
          <div className="kin-card bg-surface-warning p-3 text-sm text-text-default">
            <p className="kin-title font-semibold" role="timer" aria-live="off">
              {waitSeconds > 0
                ? `Jeda kuota: ${waitSeconds} detik`
                : "Melanjutkan proses…"}
            </p>
            {waitSeconds > 0 && (
              <p className="mt-1 text-xs leading-5">
                Versi gratis memiliki batas penggunaan. Proses akan dilanjutkan
                otomatis setelah jeda.
              </p>
            )}
          </div>
        )}
        {/* 5-Stage Visual Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {STAGES.map((stage) => {
            const state = getStageState(stage.id);
            const StageIcon = stage.icon;
            const title = stage.generateLabel;

            return (
              <div
                key={stage.id}
                className={[
                  "kin-card p-2.5 transition-all flex items-center gap-2",
                  state === "done"
                    ? "bg-surface-success text-text-default"
                    : state === "active"
                      ? "bg-brand-primary/20 text-text-default "
                      : state === "warning"
                        ? "bg-surface-warning text-text-default"
                        : state === "error"
                          ? "bg-surface-danger text-text-danger"
                          : "bg-surface-secondary text-text-disable",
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
                  <p className="text-[10px] kin-title font-semibold tracking-wide opacity-75 truncate">
                    {stage.shortLabel}
                  </p>
                  <p className="text-xs font-bold truncate">{title}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Main Flowbite-KIN ProgressBar */}
        <ProgressBar
          value={displayPercent}
          label={currentEvent?.label || "Memulai proses..."}
          size={compact ? "md" : "lg"}
          variant={barVariant}
          animated={active}
        />
      </div>
    </Card>
  );
}
