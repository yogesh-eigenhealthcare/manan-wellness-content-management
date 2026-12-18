"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleX,
  Copy,
  ExternalLink,
  Minus,
  RefreshCw,
  ScanSearch,
  TriangleAlert,
} from "lucide-react";
import { TrendChart, type TrendLine } from "@/components/charts/TrendChart";
import { BarList } from "@/components/ui/BarList";
import { KpiCard } from "@/components/ui/KpiCard";
import { formatDateTime } from "@/lib/date";
import { fetchSeoSetupStatus, runSeoSync, type SeoSetupStatus } from "@/lib/seo/api";
import { AI_ENGINE_LINKS, AI_ENGINES_COPY_ONLY, AI_PROMPT_GROUPS } from "@/lib/seo/prompts";
import { formatCompactNumber, kpi, shiftDate } from "@/lib/social/insights";
import {
  PILLAR_CATEGORIES,
  SEO_CATEGORY_LABELS,
  SEO_PILLARS,
  SEO_PILLAR_LABELS,
  SEO_RANGES,
  type CheckStatus,
  type SearchDaily,
  type SearchRow,
  type SeoAudit,
  type SeoCheck,
  type SeoPage,
  type SeoPillar,
  type SeoRangeDays,
  type SeoSearchRange,
  type SeoStatus,
  type SeoTodo,
} from "@/types/seo";

const cardClass = "studio-surface rounded-2xl border border-[var(--border-strong)] p-5 shadow-xs";

const PILLAR_COLORS: Record<SeoPillar, string> = { seo: "#2563EB", aeo: "#0B8A7A", geo: "#7C3AED" };

const PAGE_TYPE_LABELS: Record<SeoPage["pageType"], string> = {
  home: "Home",
  page: "Page",
  article: "Article",
  listing: "Listing",
  contact: "Contact",
  legal: "Legal",
};
const PAGE_TYPE_ORDER: Record<SeoPage["pageType"], number> = { home: 0, page: 1, article: 2, listing: 3, contact: 4, legal: 5 };

type Tab = "overview" | "pages" | "search" | "ai";
const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Scores & to-do" },
  { id: "pages", label: "Pages" },
  { id: "search", label: "Google Search" },
  { id: "ai", label: "AI search" },
];

function scoreColor(v: number | null | undefined): string {
  if (v === null || v === undefined) return "var(--text-muted)";
  return v >= 80 ? "var(--positive)" : v >= 50 ? "var(--warning)" : "var(--danger)";
}

function ScoreRing({ value, size = 96, stroke = 9 }: { value: number | null | undefined; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = typeof value === "number" ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Score ${value ?? "not available"}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border-subtle)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={scoreColor(value)}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${(pct / 100) * c} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x="50%"
        y="50%"
        dominantBaseline="central"
        textAnchor="middle"
        fontSize={size * 0.27}
        fontWeight={600}
        fill="var(--text-primary)"
      >
        {typeof value === "number" ? `${value}%` : "–"}
      </text>
    </svg>
  );
}

function ScoreBar({ label, value }: { label: string; value: number | null | undefined }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-[var(--text-secondary)]">{label}</span>
        <span className="font-mono-meta tabular-nums" style={{ color: scoreColor(value) }}>
          {typeof value === "number" ? `${value}%` : "–"}
        </span>
      </div>
      <div className="studio-raised h-1.5 overflow-hidden rounded-full">
        <div className="h-full rounded-full" style={{ width: `${value ?? 0}%`, backgroundColor: scoreColor(value) }} />
      </div>
    </div>
  );
}

function StatusIcon({ status }: { status: CheckStatus }) {
  const common = "h-4 w-4 shrink-0";
  if (status === "pass") return <CircleCheck className={common} strokeWidth={1.75} style={{ color: "var(--positive)" }} aria-label="Passed" />;
  if (status === "warn") return <TriangleAlert className={common} strokeWidth={1.75} style={{ color: "var(--warning)" }} aria-label="Warning" />;
  if (status === "fail") return <CircleX className={common} strokeWidth={1.75} style={{ color: "var(--danger)" }} aria-label="Failed" />;
  return <Minus className={common} strokeWidth={1.75} style={{ color: "var(--text-muted)" }} aria-label="Not applicable" />;
}

function PillarBadge({ pillar }: { pillar: SeoPillar }) {
  return (
    <span
      className="inline-flex h-5 items-center rounded-full px-2 text-[10px] font-semibold"
      style={{ color: PILLAR_COLORS[pillar], backgroundColor: `${PILLAR_COLORS[pillar]}1A` }}
    >
      {SEO_PILLAR_LABELS[pillar].name}
    </span>
  );
}

function ExternalA({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-xs text-[var(--accent-text)] hover:underline"
    >
      {children}
      <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
    </a>
  );
}

function Notice({ tone, children }: { tone: "error" | "info"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`studio-raised rounded-xl border px-4 py-3 text-xs ${
        tone === "error" ? "text-[var(--danger)]" : "text-[var(--text-secondary)]"
      }`}
    >
      {children}
    </p>
  );
}

// ---------------------------------------------------------------- Overview

function Delta({ now, before }: { now: number | null | undefined; before: number | null | undefined }) {
  if (typeof now !== "number" || typeof before !== "number" || now === before) return null;
  const up = now > before;
  return (
    <span className="text-xs font-medium" style={{ color: up ? "var(--positive)" : "var(--danger)" }}>
      {up ? "+" : ""}
      {now - before} since last audit
    </span>
  );
}

function OverviewTab({ audits }: { audits: SeoAudit[] }) {
  const latest = audits[0];
  const previous = audits[1];
  const [filter, setFilter] = useState<SeoPillar | "all">("all");

  const trend = useMemo(
    () =>
      [...audits]
        .reverse()
        .map((a) => ({ date: a.date, values: { seo: a.scores.seo, aeo: a.scores.aeo, geo: a.scores.geo } })),
    [audits]
  );
  const lines: TrendLine[] = SEO_PILLARS.map((p) => ({ key: p, label: SEO_PILLAR_LABELS[p].name, color: PILLAR_COLORS[p] }));
  const todos = latest.todos.filter((t) => filter === "all" || t.pillar === filter);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <section className={`${cardClass} flex flex-col items-center justify-center gap-2 text-center`}>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Overall</h2>
          <ScoreRing value={latest.scores.overall} size={128} stroke={11} />
          <Delta now={latest.scores.overall} before={previous?.scores.overall} />
          <p className="text-xs text-[var(--text-muted)]">
            {latest.counts.pass} passed · {latest.counts.warn} warnings · {latest.counts.fail} failed
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            {latest.pageCount} pages · audited {latest.date}
          </p>
        </section>
        {SEO_PILLARS.map((p) => (
          <section key={p} className={cardClass}>
            <div className="flex items-start gap-3">
              <ScoreRing value={latest.scores[p]} size={72} stroke={7} />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {SEO_PILLAR_LABELS[p].name}{" "}
                  <span className="font-normal text-[var(--text-muted)]">· {SEO_PILLAR_LABELS[p].long}</span>
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">{SEO_PILLAR_LABELS[p].blurb}</p>
                <Delta now={latest.scores[p]} before={previous?.scores[p]} />
              </div>
            </div>
            <div className="mt-4 space-y-2.5">
              {PILLAR_CATEGORIES[p].map((cat) => (
                <ScoreBar key={cat} label={SEO_CATEGORY_LABELS[cat]} value={latest.categories[cat]} />
              ))}
            </div>
          </section>
        ))}
      </div>
      <p className="text-[11px] text-[var(--text-muted)]">
        Scores come from our own published checklist (pass = full points, warning = half, weighted by importance), not
        from Google. Lighthouse speed figures come from Google PageSpeed Insights on a simulated phone.
      </p>

      {trend.length >= 2 ? (
        <section className={cardClass}>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Score history</h2>
          <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">One point per audit (about weekly).</p>
          <TrendChart series={trend} lines={lines} label="Score history" connectGaps format={(v) => (v === null ? "–" : `${v}%`)} />
        </section>
      ) : null}

      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">To-do list</h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Ranked by impact: how important the check is, how badly it failed, and how many pages it affects.
            </p>
          </div>
          <div className="flex gap-1.5" role="tablist" aria-label="Filter to-dos">
            {(["all", ...SEO_PILLARS] as const).map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={`inline-flex h-7 items-center rounded-full border px-3 text-xs font-medium ${
                  filter === f
                    ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]"
                    : "studio-raised text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {f === "all" ? "All" : SEO_PILLAR_LABELS[f].name}
              </button>
            ))}
          </div>
        </div>
        {todos.length === 0 ? (
          <p className="mt-4 text-xs text-[var(--text-muted)]">Nothing to fix here.</p>
        ) : (
          <ol className="mt-4 divide-y divide-[var(--border-subtle)]">
            {todos.map((t) => (
              <TodoRow key={t.checkId} todo={t} />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function TodoRow({ todo }: { todo: SeoTodo }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        <StatusIcon status={todo.status} />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-[var(--text-primary)]">{todo.title}</span>
            <PillarBadge pillar={todo.pillar} />
            <span className="text-[11px] text-[var(--text-muted)]">
              {todo.siteWide ? "Site-wide" : `${todo.pages.length} page${todo.pages.length === 1 ? "" : "s"}`} ·{" "}
              {SEO_CATEGORY_LABELS[todo.category]}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">{todo.fix}</p>
          <p className="text-xs text-[var(--text-muted)]">e.g. {todo.detail}</p>
          {todo.pages.length > 0 ? (
            <div>
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                className="inline-flex items-center gap-0.5 text-[11px] text-[var(--accent-text)] hover:underline"
              >
                {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                {open ? "Hide pages" : "Show pages"}
              </button>
              {open ? (
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {todo.pages.map((p) => (
                    <li key={p} className="studio-raised rounded-md border px-1.5 py-0.5 font-mono-meta text-[11px]">
                      {p}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------- Pages

function PagesTab({ pages, scSite }: { pages: SeoPage[]; scSite: string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const sorted = useMemo(
    () => [...pages].sort((a, b) => PAGE_TYPE_ORDER[a.pageType] - PAGE_TYPE_ORDER[b.pageType] || a.path.localeCompare(b.path)),
    [pages]
  );
  const cell = (v: number | null) => (
    <span className="font-mono-meta tabular-nums" style={{ color: scoreColor(v) }}>
      {v === null ? "–" : v}
    </span>
  );

  return (
    <section className={`${cardClass} overflow-x-auto p-0`}>
      <table className="w-full min-w-[760px] text-left text-xs">
        <thead className="text-[11px] text-[var(--text-muted)]">
          <tr className="border-b border-[var(--border-subtle)]">
            <th className="px-4 py-3 font-medium">Page</th>
            <th className="px-2 py-3 font-medium">Type</th>
            <th className="px-2 py-3 text-right font-medium">SEO</th>
            <th className="px-2 py-3 text-right font-medium">AEO</th>
            <th className="px-2 py-3 text-right font-medium">GEO</th>
            <th className="px-2 py-3 text-right font-medium">Issues</th>
            <th className="px-2 py-3 text-right font-medium">Speed</th>
            <th className="px-2 py-3 text-right font-medium">Words</th>
            <th className="px-4 py-3 text-right font-medium">Response</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => {
            const fails = p.checks.filter((c) => c.status === "fail").length;
            const warns = p.checks.filter((c) => c.status === "warn").length;
            const open = openId === p.id;
            return (
              <React.Fragment key={p.id}>
                <tr
                  className="cursor-pointer border-b border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
                  onClick={() => setOpenId(open ? null : p.id)}
                >
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                      {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                      {p.path}
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-[var(--text-secondary)]">{PAGE_TYPE_LABELS[p.pageType]}</td>
                  <td className="px-2 py-2.5 text-right">{cell(p.scores.seo)}</td>
                  <td className="px-2 py-2.5 text-right">{cell(p.scores.aeo)}</td>
                  <td className="px-2 py-2.5 text-right">{cell(p.scores.geo)}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">
                    {fails ? <span style={{ color: "var(--danger)" }}>{fails} failed</span> : null}
                    {fails && warns ? " · " : null}
                    {warns ? <span style={{ color: "var(--warning)" }}>{warns} warn</span> : null}
                    {!fails && !warns ? <span className="text-[var(--positive)]">none</span> : null}
                  </td>
                  <td className="px-2 py-2.5 text-right">{cell(p.pagespeed?.performance ?? null)}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums text-[var(--text-secondary)]">{p.wordCount}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[var(--text-secondary)]">
                    {p.httpStatus === 200 ? `${p.responseMs ?? "–"} ms` : <span className="text-[var(--danger)]">HTTP {p.httpStatus ?? "error"}</span>}
                  </td>
                </tr>
                {open ? (
                  <tr className="border-b border-[var(--border-subtle)]">
                    <td colSpan={9} className="px-4 py-4">
                      <PageDetail page={p} scSite={scSite} />
                    </td>
                  </tr>
                ) : null}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function PageDetail({ page, scSite }: { page: SeoPage; scSite: string }) {
  const [showAll, setShowAll] = useState(false);
  const ps = page.pagespeed;
  const facts: [string, React.ReactNode][] = [
    ["H1", page.h1.length ? page.h1.join(" · ") : "–"],
    ["Canonical", page.canonical ?? "–"],
    ["Words", page.wordCount],
    ["Images without alt", `${page.imagesMissingAlt} of ${page.imagesTotal}`],
    ["Question headings", page.questionHeadings],
    ["Sitemap lastmod", page.lastmod ?? "–"],
    ["Structured data", page.schemaTypes.length ? page.schemaTypes.join(", ") : "–"],
  ];
  const checks = page.checks.filter((c) => showAll || c.status !== "na");

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-2">
        <div className="studio-raised rounded-xl border p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Google result preview</div>
          <div className="mt-1 truncate text-[11px] text-[var(--text-secondary)]">{page.url.replace(/^https?:\/\//, "")}</div>
          <div className="mt-0.5 line-clamp-1 text-sm text-[var(--accent-text)]">{page.title ?? "(no title)"}</div>
          <div className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">{page.description ?? "(no description)"}</div>
        </div>
        <dl className="grid grid-cols-3 gap-x-3 gap-y-1.5 text-xs">
          {facts.map(([k, v]) => (
            <React.Fragment key={k}>
              <dt className="text-[var(--text-muted)]">{k}</dt>
              <dd className="col-span-2 break-words text-[var(--text-primary)]">{v}</dd>
            </React.Fragment>
          ))}
        </dl>
        {ps ? (
          <div className="studio-raised rounded-xl border p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[var(--text-muted)]">PageSpeed (mobile) · {ps.fetchedAt.slice(0, 10)}</span>
              <ExternalA href={`https://pagespeed.web.dev/analysis?url=${encodeURIComponent(page.url)}&form_factor=mobile`}>Details</ExternalA>
            </div>
            <div className="mt-2 grid grid-cols-4 gap-2 text-center">
              {(
                [
                  ["Performance", ps.performance],
                  ["SEO", ps.seo],
                  ["Accessibility", ps.accessibility],
                  ["Best practices", ps.bestPractices],
                ] as const
              ).map(([label, v]) => (
                <div key={label}>
                  <div className="text-lg font-semibold tabular-nums" style={{ color: scoreColor(v) }}>
                    {v ?? "–"}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">{label}</div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-[var(--text-muted)]">
              LCP {ps.lcpMs !== null ? `${(ps.lcpMs / 1000).toFixed(1)} s` : "–"} · CLS {ps.cls !== null ? ps.cls.toFixed(2) : "–"} · TBT{" "}
              {ps.tbtMs !== null ? `${Math.round(ps.tbtMs)} ms` : "–"}
              {ps.field ? ` · real users: ${ps.field.category ?? "n/a"}` : ""}
            </p>
          </div>
        ) : (
          <p className="text-xs text-[var(--text-muted)]">PageSpeed hasn't run for this page yet.</p>
        )}
        <div className="flex flex-wrap gap-3">
          <ExternalA href={page.url}>Open page</ExternalA>
          <ExternalA href={`https://search.google.com/test/rich-results?url=${encodeURIComponent(page.url)}`}>Rich Results Test</ExternalA>
          <ExternalA href={`https://search.google.com/search-console/inspect?resource_id=${encodeURIComponent(scSite)}&id=${encodeURIComponent(page.url)}`}>
            Inspect in Search Console
          </ExternalA>
        </div>
      </div>

      <div className="lg:col-span-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-[var(--text-primary)]">Checks</span>
          <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
            Show not-applicable
          </label>
        </div>
        <div className="space-y-4">
          {SEO_PILLARS.map((pillar) => {
            const list = checks.filter((c) => c.pillar === pillar);
            if (!list.length) return null;
            return (
              <div key={pillar}>
                <div className="mb-1.5 flex items-center gap-2">
                  <PillarBadge pillar={pillar} />
                  <span className="text-[11px] text-[var(--text-muted)]">score {page.scores[pillar] ?? "–"}</span>
                </div>
                <ul className="space-y-1.5">
                  {list.map((c) => (
                    <CheckRow key={c.id} check={c} />
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function CheckRow({ check }: { check: SeoCheck }) {
  return (
    <li className="flex items-start gap-2 text-xs">
      <StatusIcon status={check.status} />
      <div className="min-w-0">
        <span className="font-medium text-[var(--text-primary)]">{check.title}</span>
        <span className="text-[var(--text-muted)]"> · {check.detail}</span>
        {check.status === "warn" || check.status === "fail" ? (
          <div className="text-[var(--text-secondary)]">{check.fix}</div>
        ) : null}
      </div>
    </li>
  );
}

// ---------------------------------------------------------------- Google Search

function pctText(v: number | null) {
  return v === null ? "–" : `${Math.round(v * 1000) / 10}`;
}

function SearchTable({ title, subtitle, rows, keyFormat = (k) => k }: { title: string; subtitle?: string; rows: SearchRow[]; keyFormat?: (k: string) => string }) {
  return (
    <section className={cardClass}>
      <h2 className="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
      {subtitle ? <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
      {rows.length === 0 ? (
        <p className="mt-4 text-xs text-[var(--text-muted)]">No data for this range yet.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[11px] text-[var(--text-muted)]">
              <tr>
                <th className="py-1.5 pr-2 font-medium">{" "}</th>
                <th className="px-2 py-1.5 text-right font-medium">Clicks</th>
                <th className="px-2 py-1.5 text-right font-medium">Impr.</th>
                <th className="px-2 py-1.5 text-right font-medium">CTR</th>
                <th className="py-1.5 pl-2 text-right font-medium">Pos.</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 15).map((r) => (
                <tr key={r.key} className="border-t border-[var(--border-subtle)]">
                  <td className="max-w-[260px] truncate py-1.5 pr-2 text-[var(--text-primary)]" title={r.key}>
                    {keyFormat(r.key)}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{formatCompactNumber(r.clicks)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{formatCompactNumber(r.impressions)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{pctText(r.ctr)}%</td>
                  <td className="py-1.5 pl-2 text-right tabular-nums">{r.position === null ? "–" : r.position.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function SearchTab({
  range,
  daily,
  status,
  setup,
  isManager,
}: {
  range: SeoSearchRange | null;
  daily: SearchDaily[];
  status: SeoStatus | null;
  setup: SeoSetupStatus | null;
  isManager: boolean;
}) {
  const series = useMemo(() => {
    if (!range?.startDate) return [];
    const byDate = new Map(daily.map((d) => [d.date, d]));
    const out: { date: string; values: Record<string, number | null> }[] = [];
    for (let d = range.startDate; d <= range.endDate; d = shiftDate(d, 1)) {
      const row = byDate.get(d);
      out.push({ date: d, values: { clicks: row?.clicks ?? null, impressions: row?.impressions ?? null } });
    }
    return out;
  }, [daily, range]);

  if (!range?.totals) {
    return (
      <div className="studio-surface space-y-3 rounded-2xl border p-8 text-center">
        <ScanSearch className="mx-auto h-6 w-6 text-[var(--text-muted)]" strokeWidth={1.5} />
        <p className="text-sm font-semibold text-[var(--text-primary)]">No Google Search data yet.</p>
        <p className="mx-auto max-w-lg text-xs text-[var(--text-muted)]">
          {isManager ? (
            <>
              Add {setup?.serviceAccountEmail ? <code className="font-mono-meta">{setup.serviceAccountEmail}</code> : "the analytics service account"} as
              a user in Search Console (Settings → Users and permissions → Restricted is enough), enable the Search
              Console API in Google Cloud, then press Refresh search data.
            </>
          ) : (
            "Ask a manager to connect Search Console."
          )}
        </p>
        {status?.lastSearchError ? <p className="text-xs text-[var(--danger)]">{status.lastSearchError}</p> : null}
      </div>
    );
  }

  const t = range.totals;
  const ctrNow = t.current.ctr * 100;
  const ctrPrev = t.previous.ctr * 100;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-muted)]">
        <span>
          {range.startDate} to {range.endDate} · Search Console data is 2–3 days behind
          {status?.searchConsoleSite ? ` · property ${status.searchConsoleSite}` : ""}
        </span>
        <ExternalA href="https://search.google.com/search-console">Open Search Console</ExternalA>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Clicks from Google" value={formatCompactNumber(t.current.clicks)} kpi={kpi(t.current.clicks, t.previous.clicks)} />
        <KpiCard label="Impressions" value={formatCompactNumber(t.current.impressions)} kpi={kpi(t.current.impressions, t.previous.impressions)} />
        <KpiCard label="Click-through rate" value={(Math.round(ctrNow * 10) / 10).toString()} suffix="%" kpi={kpi(Math.round(ctrNow * 10) / 10, Math.round(ctrPrev * 10) / 10)} />
        <KpiCard
          label="Average position"
          value={t.current.position === null ? "–" : t.current.position.toFixed(1)}
          kpi={kpi(t.current.position, t.previous.position)}
          invert
          hint={t.current.position === null ? undefined : "lower is better"}
        />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className={cardClass}>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Clicks per day</h2>
          <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">Visits from Google Search results</p>
          <TrendChart series={series} lines={[{ key: "clicks", label: "Clicks", color: "#2563EB" }]} label="Clicks per day" />
        </section>
        <section className={cardClass}>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Impressions per day</h2>
          <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">Times our pages appeared in results</p>
          <TrendChart series={series} lines={[{ key: "impressions", label: "Impressions", color: "#0B8A7A" }]} label="Impressions per day" />
        </section>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SearchTable title="Top searches" subtitle="What people typed before finding us" rows={range.topQueries} />
        <SearchTable
          title="Question searches"
          subtitle="Searches phrased as questions: the ones answer engines and AI Overviews target (AEO)"
          rows={range.questionQueries}
        />
        <SearchTable
          title="Top pages in Google"
          rows={range.topPages}
          keyFormat={(k) => k.replace(/^https?:\/\/[^/]+/, "") || "/"}
        />
        <SearchTable title="Devices" rows={range.devices} keyFormat={(k) => k.charAt(0) + k.slice(1).toLowerCase()} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- AI search

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }}
      className="studio-btn-secondary inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium"
    >
      {copied ? <Check className="h-3.5 w-3.5" strokeWidth={2} /> : <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />}
      {copied ? "Copied" : label}
    </button>
  );
}

function PromptsPanel() {
  const all = AI_PROMPT_GROUPS.flatMap((g) => g.prompts.map((p) => p.text)).join("\n");
  return (
    <section className={cardClass}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Check AI visibility yourself</h2>
          <p className="mt-0.5 max-w-2xl text-xs text-[var(--text-muted)]">
            Paste these into ChatGPT, Gemini, Perplexity, Claude or Copilot, ideally in a temporary or logged-out chat so
            past conversations don&apos;t skew the answer. Note whether Manan Wellness is <strong>mentioned</strong>,
            whether mananwellness.com is <strong>linked as a source</strong>, and which competitors appear. Repeat monthly.
          </p>
        </div>
        <CopyButton text={all} label="Copy all" />
      </div>
      <div className="mt-2 flex flex-wrap gap-3">
        {AI_ENGINES_COPY_ONLY.map((e) => (
          <ExternalA key={e.name} href={e.url}>
            {e.name}
          </ExternalA>
        ))}
      </div>
      <div className="mt-5 space-y-6">
        {AI_PROMPT_GROUPS.map((g) => (
          <div key={g.id}>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">{g.title}</h3>
            <p className="text-xs text-[var(--text-muted)]">{g.description}</p>
            <ul className="mt-2 divide-y divide-[var(--border-subtle)]">
              {g.prompts.map((p) => (
                <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-[var(--text-primary)]">{p.text}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Look for: {p.lookFor}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {AI_ENGINE_LINKS.map((e) => (
                      <ExternalA key={e.name} href={e.url(p.text)}>
                        {e.name}
                      </ExternalA>
                    ))}
                    <CopyButton text={p.text} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function AiTab({ audit, range, siteUrl }: { audit: SeoAudit | undefined; range: SeoSearchRange | null; siteUrl: string }) {
  const ai = range?.aiReferrals ?? null;
  return (
    <div className="space-y-6">
      <section className={cardClass}>
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Visits from AI assistants</h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          People who clicked a link to mananwellness.com inside ChatGPT, Perplexity, Gemini, Copilot or Claude (Google
          Analytics). Answers that mention us without a click aren&apos;t counted; use the prompts below for those.
        </p>
        {ai?.totals ? (
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard label="AI visits" value={formatCompactNumber(ai.totals.current.sessions)} kpi={kpi(ai.totals.current.sessions, ai.totals.previous.sessions)} />
            <KpiCard label="AI visitors" value={formatCompactNumber(ai.totals.current.users)} kpi={kpi(ai.totals.current.users, ai.totals.previous.users)} />
          </div>
        ) : (
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            No data yet. This needs GA4_WEBSITE_PROPERTY_ID and a search-data refresh.
          </p>
        )}
      </section>
      {ai ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <BarList title="By assistant" subtitle="Sessions" rows={ai.engines} unit="visits" empty="No visits from AI assistants in this range." />
          <BarList title="Pages AI sends people to" subtitle="Landing pages" rows={ai.landingPages} unit="visits" empty="No visits from AI assistants in this range." />
        </div>
      ) : null}

      {audit ? (
        <section className={cardClass}>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Can AI crawlers read the site?</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            From robots.txt, plus a live homepage request with each crawler&apos;s user agent (audit of {audit.date}).
            “Search” crawlers decide whether AI answers can cite us; “training” ones feed future models.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead className="text-[11px] text-[var(--text-muted)]">
                <tr>
                  <th className="py-1.5 pr-2 font-medium">Crawler</th>
                  <th className="px-2 py-1.5 font-medium">Used by</th>
                  <th className="px-2 py-1.5 font-medium">Purpose</th>
                  <th className="px-2 py-1.5 font-medium">robots.txt</th>
                  <th className="py-1.5 pl-2 font-medium">Live request</th>
                </tr>
              </thead>
              <tbody>
                {audit.aiCrawlers.map((b) => (
                  <tr key={b.bot} className="border-t border-[var(--border-subtle)]">
                    <td className="py-1.5 pr-2 font-mono-meta text-[var(--text-primary)]">{b.bot}</td>
                    <td className="px-2 py-1.5 text-[var(--text-secondary)]">{b.owner}</td>
                    <td className="px-2 py-1.5 text-[var(--text-secondary)]">{b.purpose === "search" ? "Search / answers" : "Training"}</td>
                    <td className="px-2 py-1.5">
                      <span className="inline-flex items-center gap-1">
                        <StatusIcon status={b.allowedByRobots ? "pass" : b.purpose === "search" ? "fail" : "warn"} />
                        {b.allowedByRobots ? "Allowed" : "Blocked"}
                      </span>
                    </td>
                    <td className="py-1.5 pl-2 text-[var(--text-secondary)]">
                      {b.httpStatus === null ? "not tested" : (
                        <span className="inline-flex items-center gap-1">
                          <StatusIcon status={b.httpStatus === 200 ? "pass" : "fail"} />
                          HTTP {b.httpStatus}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <StatusIcon status={audit.llmsTxt.found ? "pass" : "warn"} />
              llms.txt {audit.llmsTxt.found ? `found · ${audit.llmsTxt.links} links` : "missing"}
            </span>
            <ExternalA href={`${siteUrl}/robots.txt`}>robots.txt</ExternalA>
            <ExternalA href={`${siteUrl}/llms.txt`}>llms.txt</ExternalA>
          </div>
        </section>
      ) : null}

      <PromptsPanel />
    </div>
  );
}

// ---------------------------------------------------------------- Page

interface SeoViewProps {
  status: SeoStatus | null;
  audits: SeoAudit[];
  pages: SeoPage[];
  ranges: SeoSearchRange[];
  daily: SearchDaily[];
  loading: boolean;
  error: string | null;
  isManager: boolean;
  rangeDays: SeoRangeDays;
  onRangeChange: (days: SeoRangeDays) => void;
}

const RANGE_LABELS: Record<SeoRangeDays, string> = { 7: "Last 7 days", 30: "Last 30 days", 90: "Last 90 days" };

export function SeoView({ status, audits, pages, ranges, daily, loading, error, isManager, rangeDays, onRangeChange }: SeoViewProps) {
  const [tab, setTab] = useState<Tab>("overview");
  const [busy, setBusy] = useState<"audit" | "search" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [setup, setSetup] = useState<SeoSetupStatus | null>(null);

  useEffect(() => {
    if (!isManager) return;
    fetchSeoSetupStatus()
      .then(setSetup)
      .catch(() => setSetup(null));
  }, [isManager]);

  const latest = audits[0];
  const range = ranges.find((r) => r.rangeDays === rangeDays) ?? null;
  const siteUrl = status?.siteUrl ?? latest?.siteUrl ?? "https://mananwellness.com";

  const run = async (part: "audit" | "search") => {
    setBusy(part);
    setMessage(part === "audit" ? "Auditing every page and running PageSpeed. This takes 1–4 minutes…" : null);
    try {
      const { results } = await runSeoSync(part);
      const r = results.find((x) => x.part === part);
      setMessage(
        !r || r.status === "ok"
          ? part === "audit"
            ? "Audit finished."
            : "Search data refreshed."
          : `Finished with problems: ${r.message ?? r.warnings?.join(" · ") ?? "unknown error"}`
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">SEO & AI search</h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {siteUrl.replace(/^https?:\/\//, "")} ·{" "}
            {status?.lastAuditAt ? `last audit ${formatDateTime(status.lastAuditAt)}` : "not audited yet"}
            {status?.lastSearchSyncAt ? ` · search data ${formatDateTime(status.lastSearchSyncAt)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === "search" || tab === "ai" ? (
            <select
              aria-label="Date range"
              value={rangeDays}
              onChange={(e) => onRangeChange(Number(e.target.value) as SeoRangeDays)}
              className="studio-input h-9 rounded-full border px-3 text-sm"
            >
              {SEO_RANGES.map((r) => (
                <option key={r} value={r}>
                  {RANGE_LABELS[r]}
                </option>
              ))}
            </select>
          ) : null}
          {isManager ? (
            <>
              <button
                type="button"
                onClick={() => run("search")}
                disabled={busy !== null}
                className="studio-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${busy === "search" ? "animate-spin" : ""}`} strokeWidth={1.5} />
                Refresh search data
              </button>
              <button
                type="button"
                onClick={() => run("audit")}
                disabled={busy !== null}
                className="studio-btn-accent inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium disabled:opacity-50"
              >
                <ScanSearch className={`h-4 w-4 ${busy === "audit" ? "animate-pulse" : ""}`} strokeWidth={1.5} />
                {busy === "audit" ? "Auditing…" : "Run audit"}
              </button>
            </>
          ) : null}
        </div>
      </div>

      <div role="tablist" aria-label="Section" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex h-8 items-center rounded-full border px-3.5 text-xs font-medium transition-colors ${
              tab === t.id
                ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]"
                : "studio-raised text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error ? <Notice tone="error">Could not load SEO data: {error}</Notice> : null}
      {message ? <Notice tone="info">{message}</Notice> : null}
      {status?.lastAuditStatus && status.lastAuditStatus !== "ok" && status.lastAuditError && (tab === "overview" || tab === "pages") ? (
        <Notice tone="error">
          Last audit {status.lastAuditStatus === "partial" ? "partly failed" : "failed"}: {status.lastAuditError}
        </Notice>
      ) : null}
      {status?.lastSearchStatus && status.lastSearchStatus !== "ok" && status.lastSearchError && (tab === "search" || tab === "ai") ? (
        <Notice tone="error">
          Last search sync {status.lastSearchStatus === "partial" ? "partly failed" : "failed"}: {status.lastSearchError}
        </Notice>
      ) : null}
      {isManager && (setup?.missing.length ?? 0) > 0 && (tab === "search" || tab === "ai" || tab === "overview") ? (
        <Notice tone="info">Not set up yet: {setup?.missing.join(" · ")}. Add these in Vercel environment variables.</Notice>
      ) : null}

      {loading ? (
        <div className="studio-surface rounded-2xl border p-12 text-center text-sm text-[var(--text-muted)]">Loading…</div>
      ) : (tab === "overview" || tab === "pages") && !latest ? (
        <div className="studio-surface space-y-3 rounded-2xl border p-10 text-center">
          <ScanSearch className="mx-auto h-6 w-6 text-[var(--text-muted)]" strokeWidth={1.5} />
          <p className="text-sm font-semibold text-[var(--text-primary)]">No audit yet.</p>
          <p className="mx-auto max-w-md text-xs text-[var(--text-muted)]">
            {isManager
              ? "Run the first audit to score every page in the sitemap. After that it runs automatically each week."
              : "A manager needs to run the first audit."}
          </p>
        </div>
      ) : tab === "overview" ? (
        <OverviewTab audits={audits} />
      ) : tab === "pages" ? (
        <PagesTab pages={pages} scSite={status?.searchConsoleSite ?? `sc-domain:${new URL(siteUrl).hostname}`} />
      ) : tab === "search" ? (
        <SearchTab range={range} daily={daily} status={status} setup={setup} isManager={isManager} />
      ) : (
        <AiTab audit={latest} range={range} siteUrl={siteUrl} />
      )}
    </div>
  );
}
