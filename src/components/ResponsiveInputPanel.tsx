"use client";

import React, { useId } from "react";
import { ChevronDown } from "lucide-react";

export function ResponsiveInputPanel({
  accordion,
  expanded,
  onExpandedChange,
  children,
  className = "",
}: {
  accordion: boolean;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  children: React.ReactNode;
  className?: string;
}) {
  const contentId = useId();
  return (
    <section
      aria-label={accordion ? "Panel desain" : "Mulai desain"}
      className={`kin-card bg-surface-default p-5 ${className}`}
    >
      {accordion ? (
        <h2>
          <button
            type="button"
            aria-label="Panel desain"
            aria-expanded={expanded}
            aria-controls={contentId}
            onClick={() => onExpandedChange(!expanded)}
            className="flex min-h-12 w-full items-center justify-between gap-4 rounded-kin-md text-left text-text-default cursor-pointer"
          >
            <span className="min-w-0">
              <span className="block text-base font-semibold leading-6">
                Panel desain
              </span>
              <span className="mt-0.5 block text-xs font-normal leading-5 text-text-secondary">
                Pilih AI, lalu tentukan sumber kebutuhan aplikasi.
              </span>
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`h-5 w-5 shrink-0 transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`}
            />
          </button>
        </h2>
      ) : (
        <div>
          <h2 className="text-base font-semibold leading-6 text-text-default">
            Mulai desain
          </h2>
          <p className="mt-0.5 text-xs leading-5 text-text-secondary">
            Pilih AI, lalu tentukan sumber kebutuhan aplikasi.
          </p>
        </div>
      )}
      <div
        id={contentId}
        role="region"
        aria-label="Input kebutuhan desain"
        className={`${!accordion || expanded ? "block" : "hidden"} mt-4`}
      >
        {children}
      </div>
    </section>
  );
}
