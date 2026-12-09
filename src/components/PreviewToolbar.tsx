"use client";

import { useId } from "react";
import { Code2, Eye, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "@/components/ds";

type ViewMode = "preview" | "code";
type Viewport = "auto" | "desktop" | "mobile";

interface PreviewToolbarProps {
  title: string;
  deviceTarget: "mobile" | "desktop";
  viewMode: ViewMode;
  viewport: Viewport;
  canToggleActionPanel: boolean;
  showActionPanel: boolean;
  onViewModeChange: (mode: ViewMode) => void;
  onViewportChange: (viewport: Viewport) => void;
  onToggleActionPanel: () => void;
}

export function PreviewToolbar({
  title,
  deviceTarget,
  viewMode,
  viewport,
  canToggleActionPanel,
  showActionPanel,
  onViewModeChange,
  onViewportChange,
  onToggleActionPanel,
}: PreviewToolbarProps) {
  const viewportId = useId();
  const activeDevice = viewport === "auto" ? deviceTarget : viewport;
  const automaticLabel =
    deviceTarget === "mobile" ? "Mobile · 390 px" : "Desktop";

  return (
    <section
      aria-label="Kontrol pratinjau"
      className="kin-card min-w-0 bg-surface-default p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-48">
          <h2 className="break-words text-sm font-bold text-text-default">
            {title}
          </h2>
          <p className="mt-1 text-xs text-text-secondary" aria-live="polite">
            {viewMode === "code"
              ? "Kode React + Tailwind"
              : activeDevice === "mobile"
                ? "Pratinjau mobile · 390 px"
                : "Pratinjau desktop · Responsif"}
          </p>
        </div>
        {canToggleActionPanel && (
          <Button
            variant="tertiary"
            size="sm"
            aria-pressed={!showActionPanel}
            onClick={onToggleActionPanel}
            title={
              showActionPanel
                ? "Ringkas panel desain di atas proses"
                : "Buka panel desain di atas proses"
            }
          >
            {showActionPanel ? (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            )}
            {showActionPanel ? "Perluas area" : "Tampilkan panel"}
          </Button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-4 border-t border-border-default pt-4">
        <div className="min-w-0 w-full sm:w-auto">
          <p
            className="kin-title mb-2 text-xs font-semibold text-text-secondary"
            aria-hidden="true"
          >
            Mode tampilan
          </p>
          <div
            role="group"
            aria-label="Mode tampilan"
            className="flex rounded-kin-md border border-border-default bg-surface-secondary p-1"
          >
            {(
              [
                { value: "preview", label: "Pratinjau", icon: Eye },
                { value: "code", label: "Kode React", icon: Code2 },
              ] as const
            ).map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={viewMode === value}
                onClick={() => onViewModeChange(value)}
                className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-kin-md px-3 text-sm font-semibold cursor-pointer sm:flex-none ${viewMode === value ? "bg-brand-secondary text-text-inverse" : "text-text-secondary hover:bg-surface-info"}`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {viewMode === "preview" && (
          <div className="min-w-0 w-full sm:w-auto sm:min-w-56">
            <label
              htmlFor={viewportId}
              className="mb-2 block text-xs font-semibold text-text-secondary"
            >
              Ukuran pratinjau
            </label>
            <select
              id={viewportId}
              value={viewport}
              onChange={(event) =>
                onViewportChange(event.target.value as Viewport)
              }
              className="h-[54px] w-full rounded-kin-md border border-border-default bg-surface-default px-3 text-sm text-text-default focus-visible:outline-2 focus-visible:outline-text-info focus-visible:outline-offset-2"
            >
              <option value="auto">Otomatis ({automaticLabel})</option>
              <option value="mobile">Mobile · 390 px</option>
              <option value="desktop">Desktop · Responsif</option>
            </select>
          </div>
        )}
      </div>
    </section>
  );
}
