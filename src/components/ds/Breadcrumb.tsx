"use client";

import React from "react";
import { ChevronRight, Home } from "lucide-react";

export type BreadcrumbEntry =
  | string
  | {
      label: string;
      href?: string;
      onClick?: () => void;
    };

export interface BreadcrumbProps {
  items?: BreadcrumbEntry[];
  variant?: "default" | "solid";
  showHomeIcon?: boolean;
  className?: string;
}

/**
 * Flowbite Breadcrumb (flowbite://components/breadcrumb) styled 100% with Figma KIN Foundation tokens.
 */
export function Breadcrumb({
  items = [],
  variant = "default",
  showHomeIcon = true,
  className = "",
}: BreadcrumbProps) {
  const safeItems = Array.isArray(items) ? items : [];
  if (safeItems.length === 0) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className={[
        "flex",
        variant === "solid"
          ? "px-kin-14 py-kin-10 bg-neutral-secondary-medium border border-default-medium rounded-base"
          : "",
        className,
      ].join(" ")}
    >
      <ol className="inline-flex items-center flex-wrap gap-kin-4 md:gap-kin-8">
        {safeItems.map((entry, idx) => {
          const label = typeof entry === "string" ? entry : entry.label;
          const onClick = typeof entry === "object" ? entry.onClick : undefined;
          const isFirst = idx === 0;
          const isLast = idx === safeItems.length - 1;

          return (
            <li
              key={`${label}-${idx}`}
              aria-current={isLast ? "page" : undefined}
              className="inline-flex items-center gap-kin-4 md:gap-kin-8"
            >
              {!isFirst && (
                <ChevronRight className="w-3.5 h-3.5 text-fg-disabled shrink-0" aria-hidden="true" />
              )}

              {isLast ? (
                <span className="inline-flex items-center gap-1.5 text-kin-caption font-semibold text-heading">
                  {isFirst && showHomeIcon && (
                    <Home className="w-3.5 h-3.5 text-body shrink-0" aria-hidden="true" />
                  )}
                  {label}
                </span>
              ) : onClick ? (
                <button
                  type="button"
                  onClick={onClick}
                  className="inline-flex items-center gap-1.5 text-kin-caption font-medium text-body hover:text-fg-brand transition-colors cursor-pointer"
                >
                  {isFirst && showHomeIcon && (
                    <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  {label}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-kin-caption font-medium text-body">
                  {isFirst && showHomeIcon && (
                    <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  {label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
