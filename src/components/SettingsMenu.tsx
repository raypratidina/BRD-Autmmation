"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  Cpu,
  KeyRound,
  Layers,
  Settings,
  SlidersHorizontal,
} from "lucide-react";

interface SettingsMenuProps {
  onOpenSystem: () => void;
  onOpenGuide: () => void;
  onOpenModels: () => void;
  onOpenApi: () => void;
  onOpenDesignSystem: () => void;
}

export function SettingsMenu(props: SettingsMenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const initialIndex = useRef(0);
  const menuId = useId();
  const actions = [
    {
      label: "Cara kerja sistem",
      description: "Pahami alur dari kebutuhan ke desain",
      icon: Cpu,
      action: props.onOpenSystem,
    },
    {
      label: "Panduan lengkap",
      description: "Bantuan membuat dan menguji pratinjau",
      icon: BookOpen,
      action: props.onOpenGuide,
    },
    {
      label: "Pengaturan model",
      description: "Kelola model AI yang tersedia",
      icon: SlidersHorizontal,
      action: props.onOpenModels,
    },
    {
      label: "Pengaturan API",
      description: "Hubungkan Groq atau OpenRouter",
      icon: KeyRound,
      action: props.onOpenApi,
    },
    {
      label: "Daftar design system",
      description: "Lihat komponen dan fondasi KIN",
      icon: Layers,
      action: props.onOpenDesignSystem,
    },
  ];

  useEffect(() => {
    if (!open) return;
    items.current[initialIndex.current]?.focus();
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <div ref={root} className="relative shrink-0">
      <button
        ref={trigger}
        type="button"
        aria-label="Pengaturan"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-kin-md border border-border-secondary bg-surface-default px-3 text-sm font-semibold text-text-default hover:bg-surface-secondary cursor-pointer"
        onClick={() => {
          initialIndex.current = 0;
          setOpen((value) => !value);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            initialIndex.current =
              event.key === "ArrowUp" ? actions.length - 1 : 0;
            setOpen(true);
          }
        }}
      >
        <Settings className="w-4 h-4" aria-hidden="true" />
        Pengaturan
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Pengaturan aplikasi"
          className="absolute right-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-kin-lg border border-border-default bg-surface-default p-2 shadow-kin-2"
          onKeyDown={(event) => {
            const current = items.current.findIndex(
              (item) => item === document.activeElement,
            );
            let next: number | undefined;
            if (event.key === "ArrowDown")
              next = (current + 1) % actions.length;
            if (event.key === "ArrowUp")
              next = (current - 1 + actions.length) % actions.length;
            if (event.key === "Home") next = 0;
            if (event.key === "End") next = actions.length - 1;
            if (next !== undefined) {
              event.preventDefault();
              items.current[next]?.focus();
            }
            if (event.key === "Escape") {
              event.preventDefault();
              close();
            }
            if (event.key === "Tab") close();
          }}
        >
          {actions.map(({ label, description, icon: Icon, action }, index) => (
            <React.Fragment key={label}>
              {index === 2 && (
                <div
                  role="separator"
                  className="my-2 border-t border-border-disable-secondary"
                />
              )}
              <button
                ref={(element) => {
                  items.current[index] = element;
                }}
                role="menuitem"
                aria-label={label}
                tabIndex={-1}
                type="button"
                className="flex w-full items-center gap-3 rounded-kin-md px-3 py-3 text-left text-text-default hover:bg-surface-secondary focus-visible:bg-surface-secondary cursor-pointer"
                onClick={() => {
                  close();
                  action();
                }}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-kin-md bg-surface-secondary">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="block mt-0.5 text-xs text-text-secondary leading-5">
                    {description}
                  </span>
                </span>
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
