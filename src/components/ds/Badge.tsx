"use client";

import React from "react";

export interface BadgeProps {
  variant?: "default" | "primary" | "success" | "warning" | "danger" | "info";
  children: React.ReactNode;
  className?: string;
}

const badgeVariants: Record<NonNullable<BadgeProps["variant"]>, string> = {
  default: "bg-fill-disable-secondary text-text-default",
  primary: "bg-fill-primary text-text-inverse",
  success: "bg-fill-success-secondary text-text-success",
  warning: "bg-fill-warning/25 text-text-default border border-border-warning",
  danger: "bg-fill-danger/10 text-text-danger",
  info: "bg-text-info/10 text-text-info",
};

export function Badge({ variant = "default", children, className = "" }: BadgeProps) {
  return (
    <span
      className={[
        "inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-kin-full whitespace-nowrap",
        badgeVariants[variant],
        className,
      ].join(" ")}
    >
      {children}
    </span>
  );
}
