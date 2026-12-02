"use client";

import React from "react";
import { ChevronRight } from "lucide-react";

export type BreadcrumbItem = string | { label: string; href?: string; onClick?: () => void };

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
}

export function PageHeader({ title, subtitle, breadcrumbs, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-2 pb-4 border-b border-border-disable-secondary">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav className="flex items-center gap-1.5 text-xs text-text-secondary flex-wrap">
          {breadcrumbs.map((crumb, idx) => {
            const label = typeof crumb === "string" ? crumb : crumb.label;
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={idx}>
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-text-disable" />}
                <span
                  onClick={typeof crumb === "object" ? crumb.onClick : undefined}
                  className={
                    isLast
                      ? "font-semibold text-text-default"
                      : "hover:text-text-default"
                  }
                >
                  {label}
                </span>
              </React.Fragment>
            );
          })}
        </nav>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-text-default">{title}</h1>
          {subtitle && <p className="text-xs text-text-secondary mt-0.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
      </div>
    </div>
  );
}
