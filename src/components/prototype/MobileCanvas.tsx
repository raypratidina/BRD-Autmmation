"use client";
import React, { useRef, useState } from "react";
import {
  BatteryFull,
  CircleUserRound,
  Home,
  Layers,
  MessageCircle,
  MoreHorizontal,
  Signal,
  Wifi,
} from "lucide-react";
import type { BrdDocument } from "@/lib/engine/types";
import { ScreenContent } from "./ScreenContent";
const icons = [Home, MessageCircle, Layers, CircleUserRound];
export function MobileCanvas({ document }: { document: BrdDocument }) {
  const [activeId, setActiveId] = useState(document.screens[0].id);
  const [moreOpen, setMoreOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const onNavigate = (id: string) => {
    if (!document.screens.some((screen) => screen.id === id)) return false;
    setActiveId(id);
    setMoreOpen(false);
    scrollRef.current?.scrollTo({ top: 0 });
    return true;
  };
  const visibleScreens =
    document.screens.length > 5
      ? document.screens.slice(0, 4)
      : document.screens;
  const topbar = document.project_metadata.primary_navigation === "topbar";
  const navigation = (
    <nav
      aria-label="Navigasi aplikasi"
      className={`flex shrink-0 bg-surface-default border-border-default ${topbar ? "border-b overflow-x-auto" : "border-t"}`}
    >
      {visibleScreens.map((screen, i) => {
        const Icon = icons[i % icons.length];
        return (
          <button
            type="button"
            key={screen.id}
            aria-current={screen.id === activeId ? "page" : undefined}
            onClick={() => onNavigate(screen.id)}
            className={`flex-1 min-w-0 min-h-16 flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold ${activeId === screen.id ? "text-text-default bg-brand-primary-soft" : "text-text-secondary hover:bg-surface-secondary"}`}
          >
            <Icon size={21} aria-hidden="true" />
            <span className="w-full truncate">{screen.title}</span>
          </button>
        );
      })}
      {document.screens.length > 5 && (
        <button
          type="button"
          aria-expanded={moreOpen}
          onClick={() => {
            setMoreOpen(!moreOpen);
            scrollRef.current?.scrollTo({ top: 0 });
          }}
          className="flex-1 min-h-16 flex flex-col items-center justify-center gap-1 text-[11px] text-text-secondary"
        >
          <MoreHorizontal size={21} aria-hidden="true" />
          Lainnya
        </button>
      )}
    </nav>
  );
  return (
    <section
      data-testid="mobile-canvas"
      data-viewport-width="390"
      aria-label="Pratinjau ponsel 390 piksel"
      className="mx-auto w-full max-w-[390px] rounded-[32px] border-[6px] border-brand-secondary bg-surface-secondary shadow-kin-2 overflow-hidden flex flex-col h-[780px] max-h-[900px] text-text-default"
    >
      <div
        aria-label="Status perangkat Android"
        className="flex items-center justify-between px-5 py-3 bg-surface-default text-xs font-semibold shrink-0"
      >
        <span>09.41</span>
        <span className="flex items-center gap-1.5">
          <Signal size={14} aria-label="Sinyal penuh" />
          <Wifi size={14} aria-label="Wi-Fi" />
          <BatteryFull size={18} aria-label="Baterai penuh" />
        </span>
      </div>
      <header className="px-4 py-3 bg-surface-default border-b border-border-disable-secondary shrink-0">
        <p className="font-bold text-base truncate">{document.project_title}</p>
        <p className="text-xs text-text-secondary mt-1">
          Semua yang Anda butuhkan, di sini
        </p>
      </header>
      {topbar && navigation}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto p-4 prototype-content"
      >
        {moreOpen && (
          <div
            className="mt-4 bg-surface-default border border-border-default rounded-kin-lg p-2"
            role="group"
            aria-label="Halaman lainnya"
          >
            {document.screens.slice(4).map((screen) => (
              <button
                key={screen.id}
                type="button"
                aria-current={screen.id === activeId ? "page" : undefined}
                className="block w-full min-h-12 px-3 text-left text-sm rounded-kin-md hover:bg-brand-primary-soft"
                onClick={() => onNavigate(screen.id)}
              >
                {screen.title}
              </button>
            ))}
          </div>
        )}
        <ScreenContent
          document={document}
          activeId={activeId}
          onNavigate={onNavigate}
        />
      </div>
      {!topbar && navigation}
      <div
        aria-hidden="true"
        className="h-5 bg-surface-default flex items-center justify-center shrink-0"
      >
        <span className="h-1 w-24 rounded-kin-full bg-brand-secondary" />
      </div>
    </section>
  );
}
