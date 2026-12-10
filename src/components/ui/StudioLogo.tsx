"use client";

import React from "react";

interface StudioLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
  withBadge?: boolean;
}

export function StudioLogo({
  size = "md",
  className = "",
  withBadge = false,
}: StudioLogoProps) {
  const dimensions =
    size === "sm"
      ? { box: "h-7 w-7", icon: 16 }
      : size === "lg"
        ? { box: "h-10 w-10", icon: 22 }
        : { box: "h-8 w-8", icon: 18 };

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <div
        className={`${dimensions.box} flex items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]`}
        aria-hidden="true"
      >
        <svg
          width={dimensions.icon}
          height={dimensions.icon}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="shrink-0"
        >
          {/* Outer camera / studio canvas ring */}
          <rect
            x="2.5"
            y="3.5"
            width="19"
            height="17"
            rx="5"
            stroke="currentColor"
            strokeWidth="1.8"
          />

          {/* Film / Studio reel notches */}
          <line
            x1="7.5"
            y1="3.5"
            x2="7.5"
            y2="7"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.55"
          />
          <line
            x1="16.5"
            y1="3.5"
            x2="16.5"
            y2="7"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.55"
          />

          {/* Friendly soft play triangle */}
          <path
            d="M10 8.5L16 12L10 15.5V8.5Z"
            fill="currentColor"
          />

          {/* Accent dot */}
          <circle cx="18" cy="6.5" r="1.3" fill="var(--accent)" />
        </svg>
      </div>

      {withBadge ? (
        <span className="absolute -bottom-1 -right-1.5 rounded bg-[var(--accent)] px-1 text-[10px] font-semibold text-[var(--accent-ink)]">
          Pro
        </span>
      ) : null}
    </div>
  );
}
