"use client";

import React, { useMemo, useState } from "react";
import { formatCompactNumber } from "@/lib/social/insights";

export interface TrendLine {
  key: string;
  label: string;
  color: string;
}

export interface TrendChartPoint {
  date: string;
  values: Partial<Record<string, number | null>>;
}

interface TrendChartProps {
  series: TrendChartPoint[];
  lines: TrendLine[];
  /** Accessible name, e.g. "Daily views by platform". */
  label: string;
  /** Connect gaps (use for cumulative values such as follower totals). */
  connectGaps?: boolean;
  /** Tooltip / axis value formatter (defaults to compact numbers). */
  format?: (value: number | null) => string;
}

const W = 720;
const H = 240;
const PAD = { left: 48, right: 16, top: 12, bottom: 28 };

function shortDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** Multi-line daily trend chart (SVG, no dependencies). */
export function TrendChart({ series, lines, label, connectGaps, format = formatCompactNumber }: TrendChartProps) {
  const [hover, setHover] = useState<number | null>(null);

  const { max, ticks } = useMemo(() => {
    let m = 0;
    for (const point of series) {
      for (const { key } of lines) {
        const v = point.values[key];
        if (typeof v === "number" && v > m) m = v;
      }
    }
    const step = niceStep(m / 4);
    const top = Math.max(step * 4, 1);
    return { max: top, ticks: [0, 1, 2, 3, 4].map((i) => i * step) };
  }, [series, lines]);

  const hasData = series.some((pt) => lines.some((l) => typeof pt.values[l.key] === "number"));
  if (!hasData) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
        No data for this range yet.
      </div>
    );
  }

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (series.length <= 1 ? innerW / 2 : (i / (series.length - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;

  const pathFor = (key: string) => {
    let d = "";
    let pen = false;
    series.forEach((pt, i) => {
      const v = pt.values[key];
      if (typeof v !== "number") {
        if (!connectGaps) pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  const labelEvery = Math.max(1, Math.ceil(series.length / 7));
  const hovered = hover !== null ? series[hover] : null;

  return (
    <div className="space-y-2">
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={label}
          className="h-auto w-full"
          onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const px = ((e.clientX - rect.left) / rect.width) * W;
            const i = Math.round(((px - PAD.left) / innerW) * (series.length - 1));
            setHover(Math.min(series.length - 1, Math.max(0, i)));
          }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--border-subtle)" />
              <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">
                {format(t)}
              </text>
            </g>
          ))}
          {series.map((pt, i) =>
            i % labelEvery === 0 || i === series.length - 1 ? (
              <text key={pt.date} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
                {shortDate(pt.date)}
              </text>
            ) : null
          )}
          {hover !== null ? (
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--border-strong)" />
          ) : null}
          {lines.map((l) => (
            <path key={l.key} d={pathFor(l.key)} fill="none" stroke={l.color} strokeWidth="2" strokeLinejoin="round" />
          ))}
          {hover !== null
            ? lines.map((l) => {
                const v = series[hover].values[l.key];
                return typeof v === "number" ? (
                  <circle key={l.key} cx={x(hover)} cy={y(v)} r="3.5" fill={l.color} />
                ) : null;
              })
            : null}
        </svg>
        {hovered ? (
          <div className="studio-surface pointer-events-none absolute right-2 top-2 rounded-lg border px-3 py-2 text-xs shadow-xs">
            <div className="font-semibold text-[var(--text-primary)]">{shortDate(hovered.date)}</div>
            {lines.map((l) => (
              <div key={l.key} className="flex items-center gap-2 text-[var(--text-secondary)]">
                <span className="size-2 rounded-full" style={{ backgroundColor: l.color }} />
                <span>{l.label}</span>
                <span className="font-mono-meta ml-auto pl-3 text-[var(--text-primary)]">
                  {format(hovered.values[l.key] ?? null)}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      {lines.length > 1 ? (
        <ul className="flex flex-wrap gap-4 text-xs text-[var(--text-secondary)]">
          {lines.map((l) => (
            <li key={l.key} className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded" style={{ backgroundColor: l.color }} />
              {l.label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function niceStep(raw: number): number {
  if (raw <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return nice * pow;
}
