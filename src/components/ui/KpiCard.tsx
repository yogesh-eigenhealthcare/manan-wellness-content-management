import React from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { KpiValue } from "@/lib/social/insights";

/** Headline metric with change vs the previous period. Set `invert` when lower is better. */
export function KpiCard({
  label,
  value,
  kpi,
  suffix,
  hint,
  invert,
}: {
  label: string;
  value: string;
  kpi?: KpiValue;
  suffix?: string;
  hint?: string;
  invert?: boolean;
}) {
  const change = kpi?.changePct ?? null;
  const up = change !== null && change >= 0;
  const good = invert ? !up : up;
  return (
    <div className="studio-surface flex flex-col rounded-2xl border border-[var(--border-strong)] p-4 shadow-xs">
      <span className="text-xs font-medium text-[var(--text-muted)]">{label}</span>
      <span className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-[var(--text-primary)]">
        {value}
        {suffix && value !== "–" ? <span className="text-base font-medium">{suffix}</span> : null}
      </span>
      <span className="mt-1.5 flex min-h-5 items-center gap-1 text-xs">
        {change !== null ? (
          <span
            className="inline-flex items-center gap-0.5 font-medium"
            style={{ color: change === 0 ? "var(--text-muted)" : good ? "var(--positive)" : "var(--danger)" }}
          >
            {up ? (
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5" strokeWidth={2} />
            )}
            {Math.abs(change)}%
          </span>
        ) : null}
        <span className="text-[var(--text-muted)]">{hint ?? (change !== null ? "vs previous period" : "")}</span>
      </span>
    </div>
  );
}
