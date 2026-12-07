"use client";

import React from "react";

export interface ProgressBarProps {
  value: number;
  label?: string;
  showPercentage?: boolean;
  size?: "sm" | "md" | "lg";
  variant?: "primary" | "secondary" | "success" | "danger";
  animated?: boolean;
  className?: string;
}

const sizeClasses: Record<NonNullable<ProgressBarProps["size"]>, string> = {
  sm: "h-1.5",
  md: "h-2.5",
  lg: "h-4",
};

const fillClasses: Record<NonNullable<ProgressBarProps["variant"]>, string> = {
  primary: "bg-brand-primary",
  secondary: "bg-brand-secondary",
  success: "bg-fill-success",
  danger: "bg-fill-danger",
};

/**
 * Flowbite Progress Bar (flowbite://components/progress) styled 100% with Figma KIN Foundation tokens.
 */
export function ProgressBar({
  value,
  label,
  showPercentage = true,
  size = "md",
  variant = "primary",
  animated = false,
  className = "",
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(Number(value) || 0)));

  return (
    <div className={["w-full flex flex-col gap-kin-4", className].join(" ")}>
      {(label || showPercentage) && (
        <div className="flex items-center justify-between gap-kin-8 text-kin-caption">
          <span className="font-semibold text-text-default truncate">{label ?? ""}</span>
          {showPercentage && (
            <span className="font-bold text-text-default tabular-nums shrink-0">{clamped}%</span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || "Progress"}
        className={[
          "w-full bg-surface-disabled rounded-kin-full overflow-hidden border border-border-disable-secondary",
          sizeClasses[size],
        ].join(" ")}
      >
        <div
          style={{ width: `${clamped}%` }}
          className={[
            "h-full rounded-kin-full transition-all duration-500 ease-out",
            fillClasses[variant],
            animated && clamped < 100 ? "animate-pulse" : "",
          ].join(" ")}
        />
      </div>
    </div>
  );
}
