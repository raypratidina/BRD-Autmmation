"use client";

import React from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ds";

function DesignIllustration() {
  return (
    <svg
      viewBox="0 0 440 280"
      fill="none"
      className="w-full max-w-[380px]"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse
        cx="225"
        cy="247"
        rx="168"
        ry="15"
        className="fill-border-disable-secondary"
        opacity="0.65"
      />
      <circle cx="231" cy="126" r="104" className="fill-surface-default" />
      <circle cx="346" cy="52" r="7" className="fill-brand-primary" />
      <path
        d="M72 86v12m-6-6h12M368 176v10m-5-5h10"
        className="stroke-border-secondary"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <g transform="rotate(-9 126 147)">
        <rect
          x="57"
          y="62"
          width="137"
          height="174"
          rx="13"
          className="fill-surface-default stroke-border-default"
          strokeWidth="2"
        />
        <rect
          x="73"
          y="81"
          width="34"
          height="28"
          rx="7"
          className="fill-brand-primary"
        />
        <path
          d="M83 90h14m-14 7h9"
          className="stroke-brand-secondary"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <rect
          x="117"
          y="87"
          width="56"
          height="6"
          rx="3"
          className="fill-brand-secondary"
          opacity="0.8"
        />
        <rect
          x="117"
          y="100"
          width="37"
          height="4"
          rx="2"
          className="fill-border-default"
        />
        <path
          d="M76 128h98M76 142h78M76 156h90"
          className="stroke-border-default"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <rect
          x="75"
          y="178"
          width="44"
          height="34"
          rx="5"
          className="fill-surface-info"
        />
        <rect
          x="128"
          y="178"
          width="44"
          height="34"
          rx="5"
          className="fill-surface-secondary stroke-border-default"
        />
      </g>
      <g>
        <rect
          x="225"
          y="82"
          width="164"
          height="113"
          rx="9"
          className="fill-surface-default stroke-border-default"
          strokeWidth="2"
        />
        <path
          d="M225 107h164"
          className="stroke-border-default"
          strokeWidth="1.5"
        />
        <circle cx="238" cy="95" r="3" className="fill-brand-primary" />
        <circle cx="249" cy="95" r="3" className="fill-border-default" />
        <rect
          x="238"
          y="119"
          width="35"
          height="61"
          rx="4"
          className="fill-surface-secondary"
        />
        <path
          d="M246 130h18m-18 10h13m-13 10h16"
          className="stroke-border-default"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <rect
          x="284"
          y="120"
          width="91"
          height="24"
          rx="5"
          className="fill-surface-info"
        />
        <rect
          x="284"
          y="153"
          width="40"
          height="27"
          rx="5"
          className="fill-brand-primary"
          opacity="0.65"
        />
        <rect
          x="333"
          y="153"
          width="42"
          height="27"
          rx="5"
          className="fill-surface-secondary stroke-border-default"
        />
        <path
          d="M295 195v15h-20m34-15v15h20"
          className="stroke-border-default"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
      <g transform="rotate(8 231 185)">
        <rect
          x="184"
          y="119"
          width="85"
          height="137"
          rx="16"
          className="fill-brand-secondary"
        />
        <rect
          x="190"
          y="125"
          width="73"
          height="125"
          rx="11"
          className="fill-surface-default"
        />
        <rect
          x="213"
          y="129"
          width="27"
          height="5"
          rx="2.5"
          className="fill-brand-secondary"
        />
        <rect
          x="199"
          y="145"
          width="35"
          height="5"
          rx="2.5"
          className="fill-brand-secondary"
        />
        <rect
          x="199"
          y="158"
          width="55"
          height="35"
          rx="6"
          className="fill-brand-primary"
        />
        <path
          d="M201 204h48m-48 9h35"
          className="stroke-border-default"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path d="M192 229h69" className="stroke-border-default" />
        <circle cx="205" cy="239" r="3.5" className="fill-brand-secondary" />
        <circle cx="226" cy="239" r="3.5" className="fill-border-default" />
        <circle cx="247" cy="239" r="3.5" className="fill-border-default" />
      </g>
      <g transform="translate(190 45)">
        <circle cx="16" cy="16" r="21" className="fill-brand-primary" />
        <path
          d="M7 16h18m-7-7 7 7-7 7"
          className="stroke-brand-secondary"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </g>
    </svg>
  );
}

export function PreviewEmptyState({
  onUseExample,
  disabled = false,
}: {
  onUseExample: () => void;
  disabled?: boolean;
}) {
  return (
    <section
      data-testid="preview-empty-state"
      aria-labelledby="preview-empty-title"
      className="flex min-h-[520px] lg:min-h-[710px] flex-col items-center justify-center rounded-kin-lg border border-border-disable-secondary bg-surface-secondary px-6 py-12 text-center"
    >
      <DesignIllustration />
      <div className="mt-6 max-w-md">
        <h2
          id="preview-empty-title"
          className="text-xl sm:text-2xl font-bold leading-snug text-text-default"
        >
          Belum ada pratinjau
        </h2>
        <p className="mt-3 text-sm sm:text-base leading-7 text-text-secondary">
          Mulai dari dokumen atau ceritakan kebutuhanmu. Pratinjau aplikasimu
          akan muncul di sini, siap untuk dicoba dan disempurnakan.
        </p>
        <Button
          variant="secondary"
          className="mt-6 min-h-12"
          onClick={onUseExample}
          disabled={disabled}
        >
          Gunakan contoh prompt
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}
