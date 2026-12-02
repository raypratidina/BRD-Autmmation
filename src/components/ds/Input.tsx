"use client";

import React from "react";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export function Input({
  label,
  helperText,
  error,
  className = "",
  id,
  ...props
}: InputProps) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, "-");

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-xs font-semibold text-text-default">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={[
          "h-10 px-3 text-sm text-text-default bg-surface-default rounded-kin-md border transition-colors outline-none",
          "placeholder:text-text-disable-secondary",
          "disabled:bg-surface-disabled disabled:text-text-disable disabled:border-border-disable-secondary disabled:cursor-not-allowed",
          error
            ? "border-text-danger focus:ring-2 focus:ring-text-danger/20"
            : "border-border-default focus:border-brand-secondary focus:ring-2 focus:ring-brand-secondary/10",
          className,
        ].join(" ")}
        {...props}
      />
      {error ? (
        <span className="text-xs text-text-danger">{error}</span>
      ) : helperText ? (
        <span className="text-xs text-text-secondary">{helperText}</span>
      ) : null}
    </div>
  );
}
