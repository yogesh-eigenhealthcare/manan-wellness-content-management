"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownUp,
  ArrowLeft,
  BookOpen,
  CalendarDays,
  FileText,
  FileType,
  LayoutGrid,
  List,
  ListTree,
  RefreshCw,
  Search,
} from "lucide-react";
import { useDebounce } from "@/hooks/useDebounce";
import { MarkdownArticle, type TocHeading } from "@/components/docs/MarkdownArticle";
import { PdfViewer } from "@/components/docs/PdfViewer";
import { fetchDoc, fetchDocList } from "@/lib/docs/api";
import { DOC_SORT_LABELS, sortDocs, type DocFull, type DocMeta, type DocSort } from "@/lib/docs/types";

const cardClass = "studio-surface rounded-2xl border border-[var(--border-strong)] shadow-xs";

function matches(doc: DocMeta, q: string): boolean {
  if (!q) return true;
  const hay = [doc.title, doc.description ?? "", doc.category, doc.slug, doc.type, ...doc.tags]
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}

function docHref(slug: string) {
  return `/docs?doc=${encodeURIComponent(slug)}`;
}

function Tags({ tags }: { tags: string[] }) {
  return (
    <>
      {tags.map((t) => (
        <span
          key={t}
          className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-text)]"
        >
          {t}
        </span>
      ))}
    </>
  );
}

function EmptyLibrary() {
  return (
    <div className="studio-surface space-y-3 rounded-2xl border p-10 text-center">
      <BookOpen className="mx-auto h-6 w-6 text-[var(--text-muted)]" strokeWidth={1.5} />
      <p className="text-sm font-semibold text-[var(--text-primary)]">No docs yet</p>
      <p className="mx-auto max-w-md text-xs leading-6 text-[var(--text-muted)]">
        Add markdown (<span className="font-mono">.md</span>) or PDF files to{" "}
        <span className="font-mono">src/contents</span> in the repository and deploy. Markdown files
        can start with frontmatter such as <span className="font-mono">title</span>,{" "}
        <span className="font-mono">description</span>, <span className="font-mono">category</span>{" "}
        and <span className="font-mono">date</span>.
      </p>
    </div>
  );
}

type DocLayout = "grid" | "list";
const ALL = "__all__";
const PREFS_KEY = "docs.libraryPrefs";

function loadPrefs(): { layout: DocLayout; sort: DocSort } {
  const fallback = { layout: "grid" as DocLayout, sort: "newest" as DocSort };
  if (typeof window === "undefined") return fallback;
  try {
    const p = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "{}");
    return {
      layout: p.layout === "list" ? "list" : "grid",
      sort: p.sort in DOC_SORT_LABELS ? p.sort : "newest",
    };
  } catch {
    return fallback;
  }
}

function formatDocDate(date: string | null): string | null {
  if (!date) return null;
  const d = new Date(`${date}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? date
    : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function DocIcon({ doc, className }: { doc: DocMeta; className: string }) {
  const Icon = doc.type === "pdf" ? FileType : FileText;
  return <Icon className={className} strokeWidth={1.5} />;
}

function PdfBadge() {
  return (
    <span className="rounded border border-[var(--border-strong)] px-1.5 py-px text-[10px] font-semibold text-[var(--text-secondary)]">
      PDF
    </span>
  );
}

function CategoryBadge({ category }: { category: string }) {
  return (
    <span className="font-mono-meta text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
      {category}
    </span>
  );
}

/** Staggered entrance, capped so long lists don't wait. */
function enterDelay(index: number): React.CSSProperties {
  return { animationDelay: `${Math.min(index, 12) * 30}ms` };
}

function DocGridCard({ doc, index }: { doc: DocMeta; index: number }) {
  return (
    <Link
      href={docHref(doc.slug)}
      style={enterDelay(index)}
      className={`${cardClass} animate-board-card group flex flex-col gap-2 p-5 transition-[transform,box-shadow,border-color,background-color] duration-200 hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:shadow-md motion-reduce:hover:translate-y-0`}
    >
      <div className="flex items-center justify-between gap-2">
        <CategoryBadge category={doc.category} />
        {doc.type === "pdf" && <PdfBadge />}
      </div>
      <div className="flex items-start gap-2.5">
        <DocIcon doc={doc} className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-text)]" />
        <p className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
          {doc.title}
        </p>
      </div>
      {doc.description && (
        <p className="line-clamp-3 text-xs leading-5 text-[var(--text-secondary)]">{doc.description}</p>
      )}
      {(doc.date || doc.tags.length > 0) && (
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1 text-[11px] text-[var(--text-muted)]">
          {doc.date && (
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3 w-3" strokeWidth={1.5} />
              {formatDocDate(doc.date)}
            </span>
          )}
          <Tags tags={doc.tags} />
        </div>
      )}
    </Link>
  );
}

function DocListRow({ doc, index }: { doc: DocMeta; index: number }) {
  return (
    <li className="animate-board-card" style={enterDelay(index)}>
      <Link
        href={docHref(doc.slug)}
        className="group flex items-center gap-3 px-4 py-3 transition-colors duration-200 hover:bg-[var(--accent-soft)] sm:px-5"
      >
        <DocIcon
          doc={doc}
          className="h-4 w-4 shrink-0 text-[var(--accent-text)] transition-transform duration-200 group-hover:translate-x-0.5"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
            {doc.title}
          </p>
          {doc.description && (
            <p className="truncate text-xs text-[var(--text-secondary)]">{doc.description}</p>
          )}
        </div>
        <div className="hidden shrink-0 flex-wrap items-center justify-end gap-2 md:flex">
          <Tags tags={doc.tags} />
        </div>
        {doc.type === "pdf" && <PdfBadge />}
        <div className="hidden w-28 shrink-0 text-right sm:block">
          <CategoryBadge category={doc.category} />
        </div>
        <span className="w-24 shrink-0 text-right text-[11px] tabular-nums text-[var(--text-muted)]">
          {formatDocDate(doc.date) ?? "No date"}
        </span>
      </Link>
    </li>
  );
}

/** Landing view: every doc, with search, category filter, sorting and grid/list layouts. */
function DocLibrary({ docs }: { docs: DocMeta[] }) {
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query.trim(), 250);
  const [category, setCategory] = useState<string>(ALL);
  const [layout, setLayout] = useState<DocLayout>("grid");
  const [sort, setSort] = useState<DocSort>("newest");

  // Remember the layout and sort on this device.
  useEffect(() => {
    const p = loadPrefs();
    setLayout(p.layout);
    setSort(p.sort);
  }, []);
  const savePrefs = (next: { layout: DocLayout; sort: DocSort }) => {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // Storage can be unavailable (private mode); the choice still applies now.
    }
  };

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of docs) counts.set(d.category, (counts.get(d.category) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [docs]);

  const visible = useMemo(
    () =>
      sortDocs(
        docs.filter(
          (d) => (category === ALL || d.category === category) && matches(d, debouncedQuery)
        ),
        sort
      ),
    [docs, category, debouncedQuery, sort]
  );

  // Changing filter, search or sort replays the entrance animation.
  const resultKey = `${category}|${debouncedQuery}|${sort}`;

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-xs font-medium transition-all duration-200 hover:cursor-pointer active:scale-95 ${
      active
        ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
        : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
    }`;
  const toggle = (active: boolean) =>
    `inline-flex h-8 w-8 items-center justify-center rounded-md transition-all duration-200 hover:cursor-pointer active:scale-90 ${
      active
        ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
    }`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[220px] flex-1 sm:max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            strokeWidth={1.5}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${docs.length} doc${docs.length === 1 ? "" : "s"}`}
            className="studio-input w-full rounded-lg py-2 pl-9 pr-3 text-sm"
          />
        </label>
        <div className="ml-auto flex items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <ArrowDownUp className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="sr-only">Sort by</span>
            <select
              value={sort}
              onChange={(e) => {
                const next = e.target.value as DocSort;
                setSort(next);
                savePrefs({ layout, sort: next });
              }}
              className="studio-input rounded-lg px-2.5 py-2 text-xs hover:cursor-pointer"
            >
              {(Object.keys(DOC_SORT_LABELS) as DocSort[]).map((k) => (
                <option key={k} value={k}>
                  {DOC_SORT_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <div
            role="group"
            aria-label="Layout"
            className="flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] p-0.5"
          >
            {(["grid", "list"] as DocLayout[]).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={layout === l}
                title={l === "grid" ? "Grid view" : "List view"}
                onClick={() => {
                  setLayout(l);
                  savePrefs({ layout: l, sort });
                }}
                className={toggle(layout === l)}
              >
                {l === "grid" ? (
                  <LayoutGrid className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <List className="h-4 w-4" strokeWidth={1.5} />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {categories.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setCategory(ALL)} className={chip(category === ALL)}>
            All <span className="opacity-60">{docs.length}</span>
          </button>
          {categories.map(([name, count]) => (
            <button
              key={name}
              type="button"
              onClick={() => setCategory(name)}
              className={chip(category === name)}
            >
              {name} <span className="opacity-60">{count}</span>
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--text-muted)]">
          No docs match{debouncedQuery ? ` “${debouncedQuery}”` : ""}
          {category !== ALL ? ` in ${category}` : ""}.
        </p>
      ) : layout === "grid" ? (
        <div key={`grid-${resultKey}`} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((d, i) => (
            <DocGridCard key={d.slug} doc={d} index={i} />
          ))}
        </div>
      ) : (
        <ul
          key={`list-${resultKey}`}
          className={`${cardClass} animate-board-view divide-y divide-[var(--border-subtle)] overflow-hidden`}
        >
          {visible.map((d, i) => (
            <DocListRow key={d.slug} doc={d} index={i} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** Highlights the heading currently at the top of the window. */
function useActiveHeading(headings: TocHeading[]): string | null {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (headings.length === 0) return;
    const update = () => {
      let current: string | null = headings[0].id;
      for (const h of headings) {
        const el = document.getElementById(h.id);
        if (el && el.getBoundingClientRect().top <= 120) current = h.id;
      }
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [headings]);
  return active;
}

function TableOfContents({
  headings,
  onNavigate,
}: {
  headings: TocHeading[];
  onNavigate?: () => void;
}) {
  const active = useActiveHeading(headings);
  const minLevel = Math.min(...headings.map((h) => h.level));

  if (headings.length === 0) {
    return <p className="px-2 py-2 text-xs text-[var(--text-muted)]">This doc has no subheadings.</p>;
  }
  return (
    <ul className="space-y-0.5">
      {headings.map((h) => {
        const isActive = h.id === active;
        return (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(h.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                window.history.replaceState(null, "", `#${h.id}`);
                onNavigate?.();
              }}
              style={{ paddingLeft: `${0.5 + (h.level - minLevel) * 0.85}rem` }}
              className={`block rounded-md border-l-2 py-1.5 pr-2 text-xs leading-5 transition-all duration-200 ${
                isActive
                  ? "border-[var(--accent-text)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]"
                  : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)]"
              }`}
            >
              {h.text}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** Reader view: markdown with its table of contents on the left, or a PDF at full width. */
function DocReader({ slug, reloadKey }: { slug: string; reloadKey: number }) {
  const [doc, setDoc] = useState<DocFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [headings, setHeadings] = useState<TocHeading[]>([]);
  const [tocOpen, setTocOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchDoc(slug)
      .then((r) => {
        if (cancelled) return;
        setDoc(r.doc);
        if (!window.location.hash) window.scrollTo({ top: 0 });
      })
      .catch((e: Error) => {
        if (cancelled) return;
        setDoc(null);
        setError(e.message);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [slug, reloadKey]);

  const onHeadings = useCallback((list: TocHeading[]) => {
    setHeadings(list);
    // Jump to #heading on first load of a shared link.
    const hash = window.location.hash.slice(1);
    if (hash) document.getElementById(decodeURIComponent(hash))?.scrollIntoView();
  }, []);

  const backLink = (
    <Link
      href="/docs"
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline"
    >
      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
      All docs
    </Link>
  );

  if (loading && !doc) {
    const bar = "animate-pulse rounded-md bg-[var(--accent-soft)]";
    return (
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]" aria-busy="true">
        <div className={`${cardClass} hidden h-64 space-y-3 p-5 lg:block`}>
          {[60, 80, 70, 50, 75].map((w, i) => (
            <div key={i} className={`h-3 ${bar}`} style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className={`${cardClass} space-y-4 p-8`}>
          <div className={`h-3 w-24 ${bar}`} />
          <div className={`h-8 w-2/3 ${bar}`} />
          <div className={`h-3 w-1/2 ${bar}`} />
          {[100, 95, 90, 98, 70].map((w, i) => (
            <div key={i} className={`h-3 ${bar}`} style={{ width: `${w}%` }} />
          ))}
        </div>
      </div>
    );
  }
  if (error || !doc) {
    return (
      <div className="studio-surface space-y-3 rounded-2xl border p-10 text-center">
        <p className="text-sm font-semibold text-[var(--text-primary)]">
          {error ?? "Doc not found."}
        </p>
        {backLink}
      </div>
    );
  }

  const isPdf = doc.type === "pdf";

  return (
    <div className={isPdf ? "space-y-4" : "grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]"}>
      {isPdf ? (
        backLink
      ) : (
        <aside className="animate-board-view h-fit lg:sticky lg:top-20 lg:self-start">
          <div className={`${cardClass} p-3`}>
            <div className="px-2 pb-3 pt-1">{backLink}</div>
            <button
              type="button"
              onClick={() => setTocOpen((o) => !o)}
              className="flex w-full items-center gap-2 border-t border-[var(--border-subtle)] px-2 pb-2 pt-3 text-left lg:pointer-events-none"
            >
              <ListTree className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
              <span className="font-mono-meta text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                On this page
              </span>
              <span className="ml-auto text-[10px] text-[var(--text-muted)] lg:hidden">
                {tocOpen ? "Hide" : "Show"}
              </span>
            </button>
            <nav
              className={`${tocOpen ? "block" : "hidden"} max-h-[60vh] overflow-y-auto overscroll-contain lg:block lg:max-h-[calc(100dvh-13rem)]`}
            >
              <TableOfContents headings={headings} onNavigate={() => setTocOpen(false)} />
            </nav>
          </div>
        </aside>
      )}

      <article
        key={doc.slug}
        className={`${cardClass} animate-board-view min-w-0 p-6 transition-opacity duration-200 sm:p-8 ${loading ? "opacity-60" : ""}`}
      >
        <header className="mb-6 border-b border-[var(--border-subtle)] pb-5">
          <p className="font-mono-meta text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {doc.category}
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            {doc.title}
          </h2>
          {doc.description && (
            <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">{doc.description}</p>
          )}
          {(doc.date || doc.tags.length > 0) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              {doc.date && (
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {formatDocDate(doc.date)}
                </span>
              )}
              <Tags tags={doc.tags} />
            </div>
          )}
        </header>
        {isPdf ? (
          <PdfViewer slug={doc.slug} title={doc.title} reloadKey={reloadKey} />
        ) : (
          <MarkdownArticle slug={doc.slug} markdown={doc.content} onHeadings={onHeadings} />
        )}
      </article>
    </div>
  );
}

export function DocsView({ selectedSlug }: { selectedSlug: string | null }) {
  const [docs, setDocs] = useState<DocMeta[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (selectedSlug) return;
    let cancelled = false;
    setListError(null);
    fetchDocList()
      .then((r) => !cancelled && setDocs(r.docs))
      .catch((e: Error) => !cancelled && setListError(e.message));
    return () => {
      cancelled = true;
    };
  }, [selectedSlug, reloadKey]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Docs
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Team guides and references.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="studio-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold hover:cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
          Refresh
        </button>
      </div>

      {selectedSlug ? (
        <DocReader slug={selectedSlug} reloadKey={reloadKey} />
      ) : listError ? (
        <div className="studio-surface rounded-2xl border border-[var(--danger)] p-6 text-sm text-[var(--danger)]">
          Could not load docs: {listError}
        </div>
      ) : docs === null ? (
        <div className="studio-surface rounded-2xl border p-12 text-center text-sm text-[var(--text-muted)]">
          Loading docs...
        </div>
      ) : docs.length === 0 ? (
        <EmptyLibrary />
      ) : (
        <DocLibrary docs={docs} />
      )}
    </div>
  );
}
