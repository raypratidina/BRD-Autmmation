"use client";

import React from "react";
import { X } from "lucide-react";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function Modal({ open, onClose, title, children, footer }: ModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-secondary/50 p-4">
      <div className="w-full max-w-lg bg-surface-default rounded-kin-lg shadow-kin-1 border border-border-default overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border-disable-secondary">
          <h3 className="text-base font-semibold text-text-default">{title}</h3>
          <button
            onClick={onClose}
            className="p-1 rounded-kin-sm text-text-secondary hover:bg-surface-secondary cursor-pointer"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-surface-secondary border-t border-border-disable-secondary">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
