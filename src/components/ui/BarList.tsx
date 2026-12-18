import React from "react";
import { formatCompactNumber } from "@/lib/social/insights";
import type { BreakdownRow } from "@/types/analytics";

/** Card with a ranked list of horizontal bars (top pages, channels, …). */
export function BarList({
  title,
  subtitle,
  rows,
  unit,
  format = (k) => k,
  empty = "No data for this range yet.",
}: {
  title: string;
  subtitle?: string;
  rows: BreakdownRow[];
  unit: string;
  format?: (key: string) => string;
  empty?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="studio-surface rounded-2xl border border-[var(--border-strong)] p-5 shadow-xs">
      <h2 className="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
      {subtitle ? <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
      {rows.length === 0 ? (
        <p className="mt-4 text-xs text-[var(--text-muted)]">{empty}</p>
      ) : (
        <div className="mt-4 space-y-3">
          {rows.map((r) => (
            <div key={r.key} className="space-y-1.5">
              <div className="flex justify-between gap-3 text-xs">
                <span className="truncate font-medium text-[var(--text-primary)]" title={r.key}>
                  {format(r.key)}
                </span>
                <span className="font-mono-meta shrink-0 text-[var(--text-muted)]">
                  {formatCompactNumber(r.value)} {unit}
                  {r.users !== null ? ` · ${formatCompactNumber(r.users)} users` : ""}
                </span>
              </div>
              <div className="studio-raised h-2 overflow-hidden rounded-full">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.round((r.value / max) * 100)}%`, backgroundColor: "var(--accent-border)" }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
