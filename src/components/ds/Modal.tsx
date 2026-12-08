"use client";

import React, { useEffect, useRef } from "react";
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
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const controls = () =>
      Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) || [],
      ).filter((element) => element.getClientRects().length > 0);
    (controls()[0] || dialogRef.current)?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key === "Tab") {
        const elements = controls();
        const first = elements[0];
        const last = elements[elements.length - 1];
        if (!first) {
          event.preventDefault();
          dialogRef.current?.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-secondary/50 p-kin-16"
    >
      <div
        className={[
          "w-full max-h-[calc(100dvh-2rem)] flex flex-col bg-surface-default rounded-kin-lg shadow-kin-2 border border-border-default overflow-hidden",
          modalSizeClasses[size],
        ].join(" ")}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-kin-20 py-kin-16 border-b border-border-disable-secondary">
          <h3 className="text-kin-subtitle-primary font-semibold text-text-default">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-kin-sm text-text-secondary hover:bg-surface-secondary hover:text-text-default cursor-pointer"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto p-kin-20">{children}</div>
        {footer && (
          <div className="shrink-0 flex items-center justify-end gap-kin-8 px-kin-20 py-kin-14 bg-surface-secondary border-t border-border-disable-secondary">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
