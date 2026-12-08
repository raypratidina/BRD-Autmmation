"use client";

import React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "tertiary" | "danger" | "danger-outline";
  size?: "sm" | "md" | "lg";
  icon?: React.ReactNode | React.ComponentType<{ className?: string }>;
}

const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary:
    "bg-brand-primary text-text-default hover:bg-brand-primary-hover active:bg-brand-primary-active focus-visible:ring-2 focus-visible:ring-brand-secondary",
  secondary:
    "bg-brand-secondary text-text-inverse hover:bg-brand-navy-900 focus-visible:ring-2 focus-visible:ring-brand-primary",
  tertiary:
    "bg-surface-default text-text-default border border-border-secondary hover:bg-surface-secondary focus-visible:ring-2 focus-visible:ring-brand-secondary",
  danger:
    "bg-fill-danger text-text-inverse hover:brightness-95 focus-visible:ring-2 focus-visible:ring-fill-danger",
  "danger-outline":
    "bg-transparent text-text-danger border border-border-danger hover:bg-surface-danger focus-visible:ring-2 focus-visible:ring-fill-danger",
};

const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-kin-control-sm px-kin-12 text-kin-button-sm rounded-kin-md",
  md: "h-kin-control-md px-kin-16 text-kin-button rounded-kin-md",
  lg: "h-kin-control-lg px-kin-20 text-kin-button rounded-kin-md",
};

function renderIconNode(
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
 * Flowbite Button (flowbite://components/buttons) styled 100% with Figma KIN Foundation tokens.
 */
export function Button({
  variant = "primary",
  size = "md",
  icon,
  className = "",
  disabled,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={[
        "inline-flex items-center justify-center gap-kin-8 font-semibold transition-all cursor-pointer focus:outline-none",
        "disabled:bg-surface-disabled disabled:text-text-disable disabled:border-border-disable-secondary disabled:cursor-not-allowed",
        variantClasses[variant],
        sizeClasses[size],
        className,
      ].join(" ")}
      {...props}
    >
      {renderIconNode(icon)}
      {children}
    </button>
  );
}
