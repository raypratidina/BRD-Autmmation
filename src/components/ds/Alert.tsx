"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";

export interface AlertProps {
  variant?: "info" | "success" | "warning" | "danger";
  title: string;
  description?: string;
}

const styles: Record<NonNullable<AlertProps["variant"]>, { wrap: string; icon: React.ReactNode }> = {
  info: {
    wrap: "bg-text-info/5 border-text-info/30 text-text-default",
    icon: <Info className="w-4 h-4 text-text-info shrink-0 mt-0.5" />,
  },
  success: {
    wrap: "bg-fill-success-secondary border-fill-success/30 text-text-default",
    icon: <CheckCircle2 className="w-4 h-4 text-text-success shrink-0 mt-0.5" />,
  },
  warning: {
    wrap: "bg-fill-warning/15 border-border-warning text-text-default",
    icon: <AlertTriangle className="w-4 h-4 text-text-default shrink-0 mt-0.5" />,
  },
  danger: {
    wrap: "bg-fill-danger/10 border-fill-danger/30 text-text-default",
    icon: <AlertCircle className="w-4 h-4 text-text-danger shrink-0 mt-0.5" />,
  },
};

export function Alert({ variant = "info", title, description }: AlertProps) {
  const s = styles[variant];
  return (
    <div className={`flex items-start gap-3 p-3.5 rounded-kin-md border ${s.wrap}`}>
      {s.icon}
      <div className="text-xs leading-5">
        <p className="font-semibold text-text-default">{title}</p>
        {description && <p className="text-text-secondary mt-0.5">{description}</p>}
      </div>
    </div>
  );
}
