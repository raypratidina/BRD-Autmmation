"use client";

import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge, type BadgeProps } from "./Badge";

export interface TableColumn {
  key: string;
  label: string;
  type?: "text" | "badge" | "currency" | "date";
}

export interface DataTableProps {
  columns: TableColumn[];
  rows: Array<Record<string, string | number>>;
  striped?: boolean;
  searchable?: boolean;
  onRowClick?: (row: Record<string, string | number>) => void;
}

function getBadgeVariant(value: string): BadgeProps["variant"] {
  const v = value.toLowerCase();
  if (v.includes("approv") || v.includes("setuju") || v.includes("selesai") || v.includes("active") || v.includes("paid")) {
    return "success";
  }
  if (v.includes("reject") || v.includes("tolak") || v.includes("fail") || v.includes("batal")) {
    return "danger";
  }
  if (v.includes("pend") || v.includes("menunggu") || v.includes("review") || v.includes("proses")) {
    return "warning";
  }
  if (v.includes("new") || v.includes("baru") || v.includes("info")) {
    return "info";
  }
  return "default";
}

export function DataTable({
  columns = [],
  rows = [],
  striped = true,
  searchable = true,
  onRowClick,
}: DataTableProps) {
  const safeColumns = Array.isArray(columns) ? columns : [];
  const safeRows = Array.isArray(rows) ? rows : [];
  const [query, setQuery] = useState("");

  const filteredRows = useMemo(() => {
    if (!query.trim()) return safeRows;
    const q = query.toLowerCase();
    return safeRows.filter((row) =>
      Object.values(row).some((val) => String(val).toLowerCase().includes(q))
    );
  }, [safeRows, query]);

  return (
    <div className="flex flex-col gap-3">
      {searchable && (
        <div className="relative max-w-xs">
          <Search className="w-4 h-4 text-text-disable absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari data..."
            className="w-full h-9 pl-9 pr-3 text-sm bg-surface-default border border-border-default rounded-kin-md text-text-default placeholder:text-text-disable-secondary outline-none focus:border-brand-secondary"
          />
        </div>
      )}

      <div className="overflow-x-auto border border-border-default rounded-kin-lg bg-surface-default">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-secondary border-b border-border-default">
              {safeColumns.map((col) => (
                <th
                  key={col.key}
                  className="px-4 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider whitespace-nowrap"
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-disable-secondary">
            {filteredRows.length === 0 ? (
              <tr>
                <td
                  colSpan={Math.max(1, safeColumns.length)}
                  className="px-4 py-8 text-center text-sm text-text-disable"
                >
                  Tidak ada data yang cocok.
                </td>
              </tr>
            ) : (
              filteredRows.map((row, idx) => (
                <tr
                  key={idx}
                  onClick={() => onRowClick?.(row)}
                  className={[
                    striped && idx % 2 === 1 ? "bg-surface-secondary/60" : "bg-surface-default",
                    onRowClick ? "cursor-pointer hover:bg-brand-primary/10 transition-colors" : "",
                  ].join(" ")}
                >
                  {safeColumns.map((col) => {
                    const raw = row[col.key] ?? "-";
                    return (
                      <td
                        key={col.key}
                        className="px-4 py-3 text-sm text-text-default whitespace-nowrap"
                      >
                        {col.type === "badge" ? (
                          <Badge variant={getBadgeVariant(String(raw))}>{String(raw)}</Badge>
                        ) : (
                          String(raw)
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
