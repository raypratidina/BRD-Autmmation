"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface PaginationProps {
  currentPage?: number;
  page?: number;
  totalPages: number;
  onPageChange?: (page: number) => void;
  onChange?: (page: number) => void;
  size?: "sm" | "md";
  showIcons?: boolean;
  totalItems?: number;
  pageSize?: number;
  className?: string;
}

/**
 * Flowbite Pagination (flowbite://components/pagination) styled 100% with Figma KIN Foundation tokens.
 */
export function Pagination({
  currentPage,
  page,
  totalPages = 1,
  onPageChange,
  onChange,
  size = "md",
  showIcons = true,
  totalItems,
  pageSize,
  className = "",
}: PaginationProps) {
  const safeTotal = Math.max(1, Number(totalPages) || 1);
  const activePage = Math.min(Math.max(1, Number(currentPage ?? page ?? 1) || 1), safeTotal);
  const handleChange = onPageChange ?? onChange;

  const heightCls = size === "sm" ? "h-kin-control-sm text-kin-caption" : "h-kin-control-md text-kin-body-secondary";
  const squareWidthCls = size === "sm" ? "w-kin-control-sm" : "w-kin-control-md";

  const pages: Array<number | "ellipsis"> = [];
  if (safeTotal <= 7) {
    for (let i = 1; i <= safeTotal; i++) pages.push(i);
  } else {
    pages.push(1);
    if (activePage > 3) pages.push("ellipsis");
    const start = Math.max(2, activePage - 1);
    const end = Math.min(safeTotal - 1, activePage + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (activePage < safeTotal - 2) pages.push("ellipsis");
    pages.push(safeTotal);
  }

  const showRange =
    typeof totalItems === "number" && typeof pageSize === "number" && pageSize > 0;
  const rangeStart = showRange ? Math.min((activePage - 1) * pageSize + 1, totalItems) : 0;
  const rangeEnd = showRange ? Math.min(activePage * pageSize, totalItems) : 0;

  return (
    <div
      className={[
        "flex flex-wrap items-center justify-between gap-kin-12",
        className,
      ].join(" ")}
    >
      {showRange && (
        <p className="text-kin-caption text-body">
          Menampilkan <span className="font-semibold text-heading">{rangeStart}–{rangeEnd}</span>{" "}
          dari <span className="font-semibold text-heading">{totalItems}</span> data
        </p>
      )}

      <nav aria-label="Page navigation">
        <ul className="inline-flex items-center -space-x-px">
          <li>
            <button
              type="button"
              disabled={activePage <= 1}
              onClick={() => handleChange?.(activePage - 1)}
              className={[
                "flex items-center justify-center gap-1 px-kin-12 font-semibold border border-default-medium rounded-s-base transition-colors",
                heightCls,
                activePage <= 1
                  ? "bg-disabled text-fg-disabled cursor-not-allowed"
                  : "bg-neutral-primary text-body hover:bg-neutral-tertiary hover:text-heading cursor-pointer",
              ].join(" ")}
            >
              {showIcons && <ChevronLeft className="w-4 h-4" aria-hidden="true" />}
              <span>Prev</span>
            </button>
          </li>

          {pages.map((p, idx) =>
            p === "ellipsis" ? (
              <li key={`ellipsis-${idx}`}>
                <span
                  className={[
                    "flex items-center justify-center border border-default-medium bg-neutral-primary text-body-subtle select-none",
                    heightCls,
                    squareWidthCls,
                  ].join(" ")}
                >
                  …
                </span>
              </li>
            ) : (
              <li key={p}>
                <button
                  type="button"
                  aria-current={p === activePage ? "page" : undefined}
                  onClick={() => handleChange?.(p)}
                  className={[
                    "flex items-center justify-center border border-default-medium font-semibold transition-colors cursor-pointer",
                    heightCls,
                    squareWidthCls,
                    p === activePage
                      ? "bg-brand text-heading border-brand-secondary/30 z-10 relative"
                      : "bg-neutral-primary text-body hover:bg-neutral-tertiary hover:text-heading",
                  ].join(" ")}
                >
                  {p}
                </button>
              </li>
            )
          )}

          <li>
            <button
              type="button"
              disabled={activePage >= safeTotal}
              onClick={() => handleChange?.(activePage + 1)}
              className={[
                "flex items-center justify-center gap-1 px-kin-12 font-semibold border border-default-medium rounded-e-base transition-colors",
                heightCls,
                activePage >= safeTotal
                  ? "bg-disabled text-fg-disabled cursor-not-allowed"
                  : "bg-neutral-primary text-body hover:bg-neutral-tertiary hover:text-heading cursor-pointer",
              ].join(" ")}
            >
              <span>Next</span>
              {showIcons && <ChevronRight className="w-4 h-4" aria-hidden="true" />}
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
