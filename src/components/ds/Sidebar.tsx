"use client";

import React, { useState } from "react";
import { Menu, X } from "lucide-react";

export interface SidebarItem {
  id?: string;
  label: string;
  icon?: React.ReactNode | React.ComponentType<{ className?: string }>;
  badge?: string | number;
  active?: boolean;
  onClick?: () => void;
}

export interface SidebarProps {
  brand?: React.ReactNode;
  title?: string;
  items?: SidebarItem[];
  activeId?: string;
  onSelect?: (id: string) => void;
  onChange?: (id: string) => void;
  footer?: React.ReactNode;
  variant?: "light" | "navy";
  className?: string;
}

function renderSidebarIcon(
  icon?: React.ReactNode | React.ComponentType<{ className?: string }>,
) {
  if (!icon) return null;
  if (React.isValidElement(icon)) return icon;
  if (
    typeof icon === "function" ||
    (typeof icon === "object" &&
      icon !== null &&
      "$$typeof" in icon &&
      "render" in icon)
  ) {
    const IconComp = icon as React.ComponentType<{ className?: string }>;
    return <IconComp className="w-4 h-4 shrink-0" />;
  }
  return null;
}

/**
 * Flowbite Sidebar (flowbite://components/sidebar) styled 100% with Figma KIN Foundation tokens.
 * Scoped cleanly inside its container so prototypes render properly in both desktop and mobile viewports.
 */
export function Sidebar({
  brand,
  title,
  items = [],
  activeId,
  onSelect,
  onChange,
  footer,
  variant = "light",
  className = "",
}: SidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const safeItems = Array.isArray(items) ? items : [];
  const handleSelect = onSelect ?? onChange;
  const resolvedTitle = brand ?? title;
  const isNavy = variant === "navy";

  return (
    <div className={["shrink-0", className].join(" ")}>
      {/* Mobile toggle button */}
      <div
        className={[
          "flex items-center justify-between px-kin-16 py-kin-10 border-b md:hidden",
          isNavy
            ? "bg-brand-secondary border-brand-navy-900 text-text-inverse"
            : "bg-neutral-primary-soft border-default text-heading",
        ].join(" ")}
      >
        <span className="kin-title text-kin-subtitle-secondary font-bold truncate">
          {resolvedTitle ?? "Menu"}
        </span>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-controls="kin-sidebar-nav"
          aria-expanded={mobileOpen}
          className={[
            "inline-flex items-center justify-center w-kin-control-sm h-kin-control-sm rounded-base cursor-pointer",
            isNavy
              ? "text-text-inverse hover:bg-brand-navy-900"
              : "text-body hover:bg-neutral-tertiary hover:text-heading",
          ].join(" ")}
        >
          <span className="sr-only">Open sidebar</span>
          {mobileOpen ? (
            <X className="w-5 h-5" />
          ) : (
            <Menu className="w-5 h-5" />
          )}
        </button>
      </div>

      {/* Sidebar panel */}
      <aside
        id="kin-sidebar-nav"
        aria-label="Sidebar"
        className={[
          "w-full md:w-64 h-full flex-col justify-between border-b md:border-b-0 md:border-e transition-colors",
          mobileOpen ? "flex" : "hidden md:flex",
          isNavy
            ? "bg-brand-secondary border-brand-navy-900 text-text-inverse"
            : "bg-neutral-primary-soft border-default text-heading",
        ].join(" ")}
      >
        <div className="px-kin-12 py-kin-16 overflow-y-auto flex-1">
          {resolvedTitle && (
            <div className="hidden md:flex items-center gap-kin-10 px-kin-8 pb-kin-16 mb-kin-12 border-b border-default/40">
              <span className="inline-flex items-center justify-center w-kin-32 h-kin-32 rounded-base bg-brand text-heading font-bold text-kin-caption shrink-0">
                {typeof resolvedTitle === "string"
                  ? resolvedTitle.slice(0, 2).toUpperCase()
                  : "K"}
              </span>
              <span
                className={[
                  "kin-title text-kin-subtitle-secondary font-bold truncate",
                  isNavy ? "text-text-inverse" : "text-heading",
                ].join(" ")}
              >
                {resolvedTitle}
              </span>
            </div>
          )}

          <ul className="space-y-kin-4 font-medium">
            {safeItems.map((item, idx) => {
              const itemId = item.id ?? item.label;
              const isActive =
                item.active ??
                (activeId !== undefined ? activeId === itemId : idx === 0);

              return (
                <li key={itemId}>
                  <button
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => {
                      item.onClick?.();
                      handleSelect?.(itemId);
                      setMobileOpen(false);
                    }}
                    className={[
                      "w-full flex items-center gap-kin-10 px-kin-12 py-kin-10 rounded-base text-kin-body-secondary font-semibold transition-colors cursor-pointer text-left group",
                      isActive
                        ? "bg-brand text-heading "
                        : isNavy
                          ? "text-text-inverse/80 hover:bg-brand-navy-900 hover:text-text-inverse"
                          : "text-body hover:bg-neutral-tertiary hover:text-heading",
                    ].join(" ")}
                  >
                    {renderSidebarIcon(item.icon)}
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        className={[
                          "inline-flex items-center justify-center px-2 py-0.5 text-kin-overline font-bold rounded-kin-full",
                          isActive
                            ? "bg-brand-secondary text-text-inverse"
                            : isNavy
                              ? "bg-brand-navy-900 text-text-inverse"
                              : "bg-neutral-secondary-medium border border-default text-heading",
                        ].join(" ")}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {footer && (
          <div
            className={[
              "p-kin-12 border-t",
              isNavy ? "border-brand-navy-900" : "border-default",
            ].join(" ")}
          >
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}
