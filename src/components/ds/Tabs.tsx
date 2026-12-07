"use client";

import React from "react";

export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

export interface TabsProps {
  items?: TabItem[];
  tabs?: TabItem[];
  activeId?: string;
  activeTab?: string;
  value?: string;
  onChange?: (id: string) => void;
  className?: string;
}

export function Tabs({
  items,
  tabs,
  activeId,
  activeTab,
  value,
  onChange,
  className = "",
}: TabsProps) {
  const resolvedItems = Array.isArray(items)
    ? items
    : Array.isArray(tabs)
    ? tabs
    : [];
  const resolvedActive = activeId ?? activeTab ?? value ?? resolvedItems[0]?.id;

  return (
    <div
      className={[
        "flex items-center gap-1 border-b border-border-default overflow-x-auto",
        className,
      ].join(" ")}
    >
      {resolvedItems.map((item) => {
        const active = item.id === resolvedActive;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange?.(item.id)}
            className={[
              "px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-2",
              active
                ? "border-brand-secondary text-text-default"
                : "border-transparent text-text-secondary hover:text-text-default hover:border-border-default",
            ].join(" ")}
          >
            <span>{item.label}</span>
            {typeof item.count === "number" && (
              <span
                className={[
                  "px-1.5 py-0.5 text-[10px] rounded-kin-full",
                  active
                    ? "bg-brand-primary text-text-default"
                    : "bg-surface-disabled text-text-secondary",
                ].join(" ")}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
