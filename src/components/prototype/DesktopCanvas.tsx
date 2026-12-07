"use client";
import React, { useRef, useState } from "react";
import { FileText } from "lucide-react";
import { Navbar, Sidebar } from "@/components/ds";
import type { BrdDocument } from "@/lib/engine/types";
import { ScreenContent } from "./ScreenContent";
export function DesktopCanvas({ document }: { document: BrdDocument }) {
  const [activeId, setActiveId] = useState(document.screens[0].id);
  const scrollRef = useRef<HTMLDivElement>(null);
  const onNavigate = (id: string) => {
    if (!document.screens.some((screen) => screen.id === id)) return false;
    setActiveId(id);
    scrollRef.current?.scrollTo({ top: 0 });
    return true;
  };
  const items = document.screens.map((screen) => ({
    id: screen.id,
    label: screen.title,
    icon: <FileText size={18} aria-hidden="true" />,
  }));
  const topbar = document.project_metadata.primary_navigation === "topbar";
  return (
    <section
      data-testid="desktop-canvas"
      data-viewport-width="1440"
      aria-label="Pratinjau desktop"
      className="w-full border border-border-default rounded-kin-lg bg-surface-secondary overflow-hidden shadow-kin-1"
    >
      <div className="flex min-h-[640px] flex-col md:flex-row">
        {!topbar && (
          <Sidebar
            brand={document.project_title}
            items={items}
            activeId={activeId}
            onSelect={onNavigate}
          />
        )}
        <div className="flex-1 min-w-0 flex flex-col">
          <Navbar
            brand={topbar ? document.project_title : "Ruang kerja"}
            items={topbar ? items : []}
            activeId={activeId}
            onSelect={onNavigate}
          />
          <div
            ref={scrollRef}
            className="prototype-content flex-1 p-5 overflow-y-auto max-h-[760px]"
          >
            <ScreenContent
              document={document}
              activeId={activeId}
              onNavigate={onNavigate}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
