"use client";

import React, { useState } from "react";
import { Menu, X } from "lucide-react";

export interface NavbarItem {
  id?: string;
  label: string;
  active?: boolean;
  badge?: string | number;
  onClick?: () => void;
}

export interface NavbarProps {
  brand?: React.ReactNode;
  title?: string;
  logo?: React.ReactNode;
  items?: NavbarItem[];
  links?: NavbarItem[];
  activeId?: string;
  onSelect?: (id: string) => void;
  onChange?: (id: string) => void;
  actions?: React.ReactNode;
  rightContent?: React.ReactNode;
  variant?: "light" | "navy";
  className?: string;
}

/**
 * Flowbite Navbar (flowbite://components/navbar) styled 100% with Figma KIN Foundation tokens.
 */
export function Navbar({
  brand,
  title,
  logo,
  items,
  links,
  activeId,
  onSelect,
  onChange,
  actions,
  rightContent,
  variant = "light",
  className = "",
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navItems = Array.isArray(items) ? items : Array.isArray(links) ? links : [];
  const handleSelect = onSelect ?? onChange;
  const resolvedActions = actions ?? rightContent;
  const isNavy = variant === "navy";

  const resolvedBrand = brand ?? title ?? "KIN Portal";

  return (
    <nav
      aria-label="Primary navigation"
      className={[
        "w-full border-b transition-colors",
        isNavy
          ? "bg-brand-secondary border-brand-navy-900 text-text-inverse"
          : "bg-neutral-primary border-default text-heading",
        className,
      ].join(" ")}
    >
      <div className="w-full flex flex-wrap items-center justify-between gap-kin-12 px-kin-24 py-kin-12">
        {/* Brand */}
        <div className="flex items-center gap-kin-10 min-w-0">
          {logo ? (
            logo
          ) : (
            <span className="inline-flex items-center justify-center w-kin-32 h-kin-32 rounded-base bg-brand text-heading font-bold text-kin-caption shrink-0">
              {typeof resolvedBrand === "string"
                ? resolvedBrand.slice(0, 2).toUpperCase()
                : "K"}
            </span>
          )}
          <span
            className={[
              "kin-title text-kin-subtitle-primary font-bold whitespace-nowrap truncate",
              isNavy ? "text-text-inverse" : "text-heading",
            ].join(" ")}
          >
            {resolvedBrand}
          </span>
        </div>

        {/* Right actions & Mobile toggle */}
        <div className="flex items-center gap-kin-8 md:order-2">
          {resolvedActions && (
            <div className="flex items-center gap-kin-8 flex-wrap">{resolvedActions}</div>
          )}
          {navItems.length > 0 && (
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-controls="kin-navbar-menu"
              aria-expanded={mobileOpen}
              className={[
                "inline-flex items-center justify-center w-kin-control-sm h-kin-control-sm rounded-base md:hidden cursor-pointer focus:outline-none focus:ring-2",
                isNavy
                  ? "text-text-inverse hover:bg-brand-navy-900 focus:ring-brand"
                  : "text-body hover:bg-neutral-secondary-soft hover:text-heading focus:ring-neutral-tertiary",
              ].join(" ")}
            >
              <span className="sr-only">Toggle navigation menu</span>
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}
        </div>

        {/* Navigation links */}
        {navItems.length > 0 && (
          <div
            id="kin-navbar-menu"
            className={[
              "w-full md:flex md:w-auto md:order-1",
              mobileOpen ? "block" : "hidden",
            ].join(" ")}
          >
            <ul
              className={[
                "flex flex-col md:flex-row md:items-center gap-kin-4 md:gap-kin-8 mt-kin-12 md:mt-0 p-kin-12 md:p-0 rounded-base border md:border-0",
                isNavy
                  ? "bg-brand-navy-900 md:bg-transparent border-brand-navy-900"
                  : "bg-neutral-secondary-soft md:bg-transparent border-default",
              ].join(" ")}
            >
              {navItems.map((item, idx) => {
                const itemId = item.id ?? item.label;
                const isActive =
                  item.active ?? (activeId !== undefined ? activeId === itemId : idx === 0);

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
                        "w-full md:w-auto flex items-center justify-between md:justify-center gap-kin-8 px-kin-12 py-kin-8 rounded-base text-kin-body-secondary font-semibold transition-colors cursor-pointer whitespace-nowrap",
                        isActive
                          ? "bg-brand text-heading"
                          : isNavy
                          ? "text-text-inverse/80 hover:text-text-inverse hover:bg-brand-navy-900"
                          : "text-body hover:text-heading hover:bg-neutral-tertiary",
                      ].join(" ")}
                    >
                      <span>{item.label}</span>
                      {item.badge !== undefined && (
                        <span
                          className={[
                            "px-1.5 py-0.5 text-kin-overline font-bold rounded-kin-full",
                            isActive
                              ? "bg-brand-secondary text-text-inverse"
                              : "bg-neutral-tertiary text-heading",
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
        )}
      </div>
    </nav>
  );
}
