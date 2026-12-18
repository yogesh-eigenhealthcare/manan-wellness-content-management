"use client";

import React from "react";
import Link from "next/link";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { resolveDocLink } from "@/lib/docs/types";

export interface TocHeading {
  id: string;
  text: string;
  level: number;
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-");
}

interface MdNode {
  type: string;
  value?: string;
  depth?: number;
  children?: MdNode[];
  data?: { hProperties?: Record<string, unknown> };
}

function nodeText(node: MdNode): string {
  return node.value ?? (node.children ?? []).map(nodeText).join("");
}

/** Gives every heading a stable, unique id so the table of contents can link to it. */
function remarkHeadingIds() {
  return (tree: MdNode) => {
    const seen = new Map<string, number>();
    const visit = (node: MdNode) => {
      if (node.type === "heading") {
        const base = slugifyHeading(nodeText(node)) || "section";
        const n = seen.get(base) ?? 0;
        seen.set(base, n + 1);
        node.data = {
          ...node.data,
          hProperties: { ...node.data?.hProperties, id: n ? `${base}-${n}` : base },
        };
      }
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}

function heading(level: 1 | 2 | 3 | 4 | 5 | 6, className: string) {
  const Tag = `h${level}` as const;
  const Heading = ({ children, id }: { children?: React.ReactNode; id?: string }) => (
    <Tag id={id} className={`scroll-mt-24 ${className}`}>
      {children}
    </Tag>
  );
  Heading.displayName = `MarkdownH${level}`;
  return Heading;
}

/**
 * Renders a doc's markdown (GitHub-flavoured: tables, task lists, strikethrough).
 * Raw HTML in the markdown is shown as text, never executed.
 */
export function MarkdownArticle({
  slug,
  markdown,
  onHeadings,
}: {
  slug: string;
  markdown: string;
  /** Called after render with the doc's headings (h1 to h4) for a table of contents. */
  onHeadings?: (headings: TocHeading[]) => void;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!onHeadings || !ref.current) return;
    const found = Array.from(ref.current.querySelectorAll<HTMLElement>("h1[id], h2[id], h3[id], h4[id]"));
    onHeadings(
      found.map((el) => ({
        id: el.id,
        text: el.textContent?.trim() ?? "",
        level: Number(el.tagName.slice(1)),
      }))
    );
  }, [markdown, onHeadings]);

  const components: Components = {
    h1: heading(1, "mt-8 mb-4 font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] first:mt-0"),
    h2: heading(2, "mt-8 mb-3 border-b border-[var(--border-subtle)] pb-2 font-display text-xl font-semibold text-[var(--text-primary)]"),
    h3: heading(3, "mt-6 mb-2 text-base font-semibold text-[var(--text-primary)]"),
    h4: heading(4, "mt-5 mb-2 text-sm font-semibold text-[var(--text-primary)]"),
    h5: heading(5, "mt-4 mb-1 text-sm font-semibold text-[var(--text-secondary)]"),
    h6: heading(6, "mt-4 mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]"),
    p: ({ children }) => (
      <p className="my-3 text-sm leading-7 text-[var(--text-secondary)]">{children}</p>
    ),
    a: ({ href = "", children }) => {
      const docHref = resolveDocLink(slug, href);
      const cls = "font-medium text-[var(--accent-text)] underline-offset-2 hover:underline";
      if (docHref) {
        return (
          <Link href={docHref} className={cls}>
            {children}
          </Link>
        );
      }
      if (href.startsWith("#")) {
        return (
          <a href={href} className={cls}>
            {children}
          </a>
        );
      }
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
          {children}
        </a>
      );
    },
    ul: ({ children, className }) => (
      <ul
        className={`my-3 space-y-1.5 pl-6 text-sm leading-7 text-[var(--text-secondary)] ${
          className?.includes("contains-task-list") ? "list-none pl-1" : "list-disc"
        }`}
      >
        {children}
      </ul>
    ),
    ol: ({ children, start }) => (
      <ol
        start={start}
        className="my-3 list-decimal space-y-1.5 pl-6 text-sm leading-7 text-[var(--text-secondary)]"
      >
        {children}
      </ol>
    ),
    li: ({ children }) => <li className="marker:text-[var(--text-muted)]">{children}</li>,
    input: ({ checked, type }) =>
      type === "checkbox" ? (
        <input
          type="checkbox"
          checked={!!checked}
          readOnly
          disabled
          className="mr-2 h-3.5 w-3.5 translate-y-0.5 accent-teal-600"
        />
      ) : null,
    blockquote: ({ children }) => (
      <blockquote className="my-4 rounded-r-lg border-l-4 border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-1 text-[var(--text-secondary)]">
        {children}
      </blockquote>
    ),
    hr: () => <hr className="my-8 border-[var(--border-subtle)]" />,
    pre: ({ children }) => (
      <pre className="studio-raised my-4 overflow-x-auto rounded-xl border border-[var(--border-subtle)] p-4 font-mono text-[12.5px] leading-5 text-[var(--text-primary)] [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-[1em]">
        {children}
      </pre>
    ),
    code: ({ children, className }) => (
      <code
        className={`rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[0.85em] text-[var(--text-primary)] ${className ?? ""}`}
      >
        {children}
      </code>
    ),
    table: ({ children }) => (
      <div className="my-4 overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
        <table className="w-full border-collapse text-left text-sm">{children}</table>
      </div>
    ),
    thead: ({ children }) => <thead className="studio-raised">{children}</thead>,
    th: ({ children, style }) => (
      <th
        style={style}
        className="border-b border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
      >
        {children}
      </th>
    ),
    td: ({ children, style }) => (
      <td
        style={style}
        className="border-b border-[var(--border-subtle)] px-3 py-2 align-top text-[var(--text-secondary)]"
      >
        {children}
      </td>
    ),
    img: ({ src, alt }) =>
      typeof src === "string" && src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt ?? ""} className="my-4 max-w-full rounded-xl border border-[var(--border-subtle)]" />
      ) : null,
    strong: ({ children }) => (
      <strong className="font-semibold text-[var(--text-primary)]">{children}</strong>
    ),
  };

  return (
    <div ref={ref} className="min-w-0 break-words">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkHeadingIds]} components={components}>
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
