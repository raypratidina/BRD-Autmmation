"use client";

import { CheckCircle2, ChevronDown } from "lucide-react";
import { Alert, Badge } from "@/components/ds";
import { DocumentValidationReport } from "@/components/DocumentValidationReport";
import { TokenUsageReport } from "@/components/TokenUsageReport";
import { PROVIDER_LABELS } from "@/lib/models";
import type { GeneratedPrototype, GuardrailReport } from "@/lib/types";

export function AnalysisAccordion({
  prototype,
  guardrail,
}: {
  prototype: GeneratedPrototype;
  guardrail: GuardrailReport;
}) {
  return (
    <details
      data-testid="analysis-accordion"
      className="group/analysis rounded-kin-lg border border-border-disable-secondary bg-surface-default"
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-kin-lg px-5 py-4 text-text-default hover:bg-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-secondary [&::-webkit-details-marker]:hidden">
        <h3 className="text-base font-semibold leading-6">Hasil analisis</h3>
        <ChevronDown
          aria-hidden="true"
          className="h-4 w-4 shrink-0 transition-transform group-open/analysis:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="border-t border-border-disable-secondary p-5">
        {prototype.summary && (
          <p className="mb-4 text-xs leading-5 text-text-secondary">
            {prototype.summary}
          </p>
        )}

        <div className="flex flex-col gap-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-text-secondary">Mode Engine</span>
            <Badge variant="info">
              {`${PROVIDER_LABELS[prototype.generatedBy]} (${prototype.modelUsed || "LLM"})`}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-text-secondary">Perangkat</span>
            <Badge variant="primary">
              {prototype.project_metadata?.device_target || "mobile"} ·{" "}
              {prototype.project_metadata?.viewport_width || 390}px
            </Badge>
          </div>
          <p className="text-text-secondary">Mode baca: teks saja</p>
          {prototype.tokenUsage && (
            <TokenUsageReport usage={prototype.tokenUsage} />
          )}
          {prototype.documentValidation && (
            <DocumentValidationReport report={prototype.documentValidation} />
          )}
          {prototype.documentMetrics?.parser && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-text-secondary">Pembaca dokumen</span>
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
                <span className="text-text-secondary">Panduan desain</span>
                <Badge variant="success">UI UX Pro Max</Badge>
              </div>
              <p className="text-text-secondary">
                {prototype.designGuidance.ruleIds.length} panduan UX disertakan
                saat menyusun desain ini.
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-text-secondary">Flow Terdeteksi</span>
            <span className="font-semibold text-text-default">
              {prototype.detectedFlowType}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-text-secondary">Kepatuhan Token & DS</span>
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
      </div>
    </details>
  );
}
