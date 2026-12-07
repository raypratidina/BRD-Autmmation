"use client";
import React, { useMemo } from "react";
import { normalizeDocument } from "@/lib/engine/normalize";
import type { BrdDocument, DeviceTarget } from "@/lib/engine/types";
import { MobileCanvas } from "./MobileCanvas";
import { DesktopCanvas } from "./DesktopCanvas";
export function PrototypeCanvas({
  document,
  viewport,
}: {
  document: BrdDocument | unknown;
  viewport?: DeviceTarget;
}) {
  const normalized = useMemo(() => {
    const safe = normalizeDocument(document);
    // A manual preview override never changes the saved project metadata.
    return viewport
      ? normalizeDocument({
          ...safe,
          project_metadata: {
            ...safe.project_metadata,
            device_target: viewport,
            primary_navigation:
              safe.project_metadata.primary_navigation === "topbar"
                ? "topbar"
                : viewport === "mobile"
                  ? "bottom_navigation"
                  : "sidebar",
          },
        })
      : safe;
  }, [document, viewport]);
  const resetKey = JSON.stringify(normalized);
  return normalized.project_metadata.device_target === "mobile" ? (
    <MobileCanvas key={resetKey} document={normalized} />
  ) : (
    <DesktopCanvas key={resetKey} document={normalized} />
  );
}
