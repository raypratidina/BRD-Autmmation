"use client";

import React from "react";
import { Breadcrumb, type BreadcrumbEntry } from "./Breadcrumb";

export type BreadcrumbItem = BreadcrumbEntry;

export interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  className?: string;
}

/**
 * KIN Fallback Component (not available as a composite component in Flowbite MCP).
 * Composes Flowbite Breadcrumb with Figma KIN Foundation typography, spacing, and color tokens.
 * Includes built-in balanced padding so it never touches container edges even when placed directly under Navbar.
 */
export function PageHeader({
  title,
  subtitle,
  breadcrumbs,
  actions,
  className = "",
}: PageHeaderProps) {
  return (
    <div
      className={[
        "flex flex-col gap-kin-8 kin-card bg-surface-default px-kin-24 py-kin-16",
        className,
      ].join(" ")}
    >
      {breadcrumbs && breadcrumbs.length > 0 && (
        <Breadcrumb items={breadcrumbs} showHomeIcon={false} />
      )}
      <div className="flex flex-wrap items-center justify-between gap-kin-16">
        <div className="min-w-0 flex-1">
          <h1 className="text-kin-h6 font-bold text-text-default">{title}</h1>
          {subtitle && (
            <div className="text-kin-caption text-text-secondary mt-kin-4">
              {subtitle}
            </div>
          )}
        </div>
        {actions && (
          <div className="flex items-center gap-kin-8 flex-wrap shrink-0">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
