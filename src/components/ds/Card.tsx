"use client";

import React from "react";

export interface CardProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  elevated?: boolean;
  children?: React.ReactNode;
  className?: string;
  action?: React.ReactNode;
}

export function Card({
  title,
  subtitle,
  elevated = false,
  children,
  className = "",
  action,
}: CardProps) {
  return (
    <div
      className={[
        "bg-surface-default border border-border-disable-secondary rounded-kin-lg p-5",
        elevated ? "shadow-kin-1" : "",
        className,
      ].join(" ")}
    >
      {(title || subtitle || action) && (
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div className="min-w-0 flex-1 basis-40">
            {title && (
              <h3 className="text-base font-semibold text-text-default leading-6">
                {title}
              </h3>
            )}
            {subtitle && (
              <div className="text-xs text-text-secondary mt-0.5 leading-4">
                {subtitle}
              </div>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
}
