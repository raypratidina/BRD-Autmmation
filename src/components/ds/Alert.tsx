"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";

export interface AlertProps {
  variant?: "info" | "success" | "warning" | "danger";
  title: React.ReactNode;
  description?: React.ReactNode;
}

const styles: Record<
  NonNullable<AlertProps["variant"]>,
  { wrap: string; icon: React.ReactNode }
> = {
  info: {
    wrap: "bg-surface-info text-text-default",
    icon: (
      <Info
        className="w-4 h-4 text-icon-info shrink-0 mt-0.5"
        aria-hidden="true"
      />
    ),
  },
  success: {
    wrap: "bg-surface-success text-text-default",
    icon: (
      <CheckCircle2
        className="w-4 h-4 text-icon-success shrink-0 mt-0.5"
        aria-hidden="true"
      />
    ),
  },
  warning: {
    wrap: "bg-surface-warning text-text-default",
    icon: (
      <AlertTriangle
        className="w-4 h-4 text-text-default shrink-0 mt-0.5"
        aria-hidden="true"
      />
    ),
  },
  danger: {
    wrap: "bg-surface-danger text-text-default",
    icon: (
      <AlertCircle
        className="w-4 h-4 text-icon-danger shrink-0 mt-0.5"
        aria-hidden="true"
      />
    ),
  },
};

/**
 * Flowbite Alert (flowbite://components/alert) styled 100% with Figma KIN Foundation tokens.
 */
export function Alert({ variant = "info", title, description }: AlertProps) {
  const s = styles[variant];
  return (
    <div
      role="alert"
      className={`flex items-start gap-kin-12 p-kin-14 kin-card ${s.wrap}`}
    >
      {s.icon}
      <div className="text-kin-caption min-w-0 flex-1">
        <div className="kin-title font-semibold text-text-default">{title}</div>
        {description && (
          <div className="text-text-secondary mt-kin-2">{description}</div>
        )}
      </div>
    </div>
  );
}
