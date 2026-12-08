"use client";

import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge, type BadgeProps } from "./Badge";

export interface TableColumn {
  key: string;
  label: string;
  type?: "text" | "badge" | "currency" | "date";
}

export type TableCellValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | React.ReactNode
  | Record<string, unknown>;

export interface DataTableProps {
  columns: TableColumn[];
  rows: Array<Record<string, TableCellValue>>;
  striped?: boolean;
  searchable?: boolean;
  onRowClick?: (row: Record<string, TableCellValue>) => void;
}

function getBadgeVariant(value: string): BadgeProps["variant"] {
  const v = value.toLowerCase();
  if (
    v.includes("approv") ||
    v.includes("setuju") ||
    v.includes("selesai") ||
    v.includes("active") ||
    v.includes("aktif") ||
    v.includes("hadir") ||
    v.includes("tepat") ||
    v.includes("paid") ||
    v.includes("lunas")
  ) {
    return "success";
  }
  if (
    v.includes("reject") ||
    v.includes("tolak") ||
    v.includes("fail") ||
    v.includes("gagal") ||
    v.includes("batal") ||
    v.includes("alpha") ||
    v.includes("absen") ||
    v.includes("tidak hadir")
  ) {
    return "danger";
  }
  if (
    v.includes("pend") ||
    v.includes("menunggu") ||
    v.includes("review") ||
    v.includes("proses") ||
    v.includes("telat") ||
    v.includes("terlambat") ||
    v.includes("izin") ||
    v.includes("cuti")
  ) {
    return "warning";
  }
  if (
    v.includes("new") ||
    v.includes("baru") ||
    v.includes("info") ||
    v.includes("wfh")
  ) {
    return "info";
  }
  return "default";
}

function extractSearchableText(val: TableCellValue): string {
  if (val === null || val === undefined) return "";
  if (
    typeof val === "string" ||
    typeof val === "number" ||
    typeof val === "boolean"
  ) {
    return String(val);
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(val)) {
    return extractSearchableText(val.props?.children);
  }
  if (Array.isArray(val)) {
    return val.map(extractSearchableText).join(" ");
  }
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    const candidate =
      obj.label ?? obj.text ?? obj.name ?? obj.status ?? obj.value;
    if (candidate !== undefined)
      return extractSearchableText(candidate as TableCellValue);
  }
  return "";
}

function renderCellValue(
  raw: TableCellValue,
  type?: TableColumn["type"],
): React.ReactNode {
  if (raw === null || raw === undefined || raw === "") {
    return <span className="text-text-disable">-</span>;
  }

  // If AI passed a JSX element directly (e.g. <Badge>Hadir</Badge>), render it cleanly without String()
  if (React.isValidElement(raw)) {
    return raw;
  }

  // Handle plain object payloads like { label: "Hadir", variant: "success" }
  let resolvedText: string;
  let explicitVariant: BadgeProps["variant"] | undefined;
  if (typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    const textCandidate =
      obj.label ?? obj.text ?? obj.name ?? obj.status ?? obj.value ?? "-";
    resolvedText = String(textCandidate);
    if (
      typeof obj.variant === "string" &&
      ["default", "primary", "success", "warning", "danger", "info"].includes(
        obj.variant,
      )
    ) {
      explicitVariant = obj.variant as BadgeProps["variant"];
    }
  } else {
    resolvedText = String(raw);
  }

  if (type === "badge") {
    return (
      <Badge variant={explicitVariant ?? getBadgeVariant(resolvedText)}>
        {resolvedText}
      </Badge>
    );
  }

  if (type === "currency" && typeof raw === "number") {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(raw);
  }

  return resolvedText;
}

/**
 * Flowbite Table / DataTable (flowbite://components/tables) styled 100% with Figma KIN Foundation tokens.
 */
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
      Object.values(row).some((val) =>
        extractSearchableText(val).toLowerCase().includes(q),
      ),
    );
  }, [safeRows, query]);

  return (
    <div className="flex flex-col gap-kin-12 w-full">
      {searchable && (
        <div className="relative w-full max-w-xs">
          <Search className="w-4 h-4 text-text-disable absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari data..."
            className="w-full h-kin-control-md pl-9 pr-3 text-kin-body-secondary bg-surface-default border border-border-default rounded-kin-md text-text-default placeholder:text-text-disable-secondary outline-none focus:border-brand-secondary focus:ring-2 focus:ring-brand-secondary/10"
          />
        </div>
      )}

      <div className="kin-card overflow-x-auto bg-surface-default">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-secondary border-b border-border-default">
              {safeColumns.map((col) => (
                <th
                  key={col.key}
                  className="px-kin-16 py-kin-12 text-kin-caption font-semibold text-text-secondary uppercase tracking-wider whitespace-nowrap"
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
                  className="px-kin-16 py-kin-32 text-center text-kin-body-secondary text-text-disable"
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
                    striped && idx % 2 === 1
                      ? "bg-surface-secondary/60"
                      : "bg-surface-default",
                    onRowClick
                      ? "cursor-pointer hover:bg-brand-primary/10 transition-colors"
                      : "",
                  ].join(" ")}
                >
                  {safeColumns.map((col) => (
                    <td
                      key={col.key}
                      className="px-kin-16 py-kin-12 text-kin-body-secondary text-text-default whitespace-nowrap"
                    >
                      {renderCellValue(row[col.key], col.type)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
