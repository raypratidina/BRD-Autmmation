"use client";

import React from "react";
import { X } from "lucide-react";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: "md" | "lg" | "xl";
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const modalSizeClasses: Record<NonNullable<ModalProps["size"]>, string> = {
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-3xl",
};

/**
 * Flowbite Modal (flowbite://components/modal) styled 100% with Figma KIN Foundation tokens.
 */
export function Modal({
  open,
  onClose,
  title,
  size = "md",
  children,
  footer,
}: ModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-secondary/50 p-kin-16"
    >
      <div
        className={[
          "w-full bg-surface-default rounded-kin-lg shadow-kin-2 border border-border-default overflow-hidden",
          modalSizeClasses[size],
        ].join(" ")}
      >
        <div className="flex items-center justify-between px-kin-20 py-kin-16 border-b border-border-disable-secondary">
          <h3 className="text-kin-subtitle-primary font-semibold text-text-default">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-kin-4 rounded-kin-sm text-text-secondary hover:bg-surface-secondary hover:text-text-default cursor-pointer"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-kin-20">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-kin-8 px-kin-20 py-kin-14 bg-surface-secondary border-t border-border-disable-secondary">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
