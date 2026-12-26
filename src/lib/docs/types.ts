export type DocType = "markdown" | "pdf";

/** Metadata for one markdown or PDF file in `src/contents`. */
export interface DocMeta {
  /**
   * Path inside src/contents. Markdown drops the extension ("brand/voice");
   * PDFs keep it ("brand/guide.pdf"), so the two can share a name.
   */
  slug: string;
  type: DocType;
  title: string;
  description: string | null;
  /** Sidebar group. Defaults to the sub-folder name, or "General". */
  category: string;
  /** YYYY-MM-DD from frontmatter `date`, if given. */
  date: string | null;
  tags: string[];
}

export interface DocFull extends DocMeta {
  /** Markdown body with the frontmatter removed. Empty for PDFs. */
  content: string;
}

export function isPdfSlug(slug: string): boolean {
  return /\.pdf$/i.test(slug);
}

export const DEFAULT_DOC_CATEGORY = "General";

export type DocSort = "newest" | "oldest" | "title-asc" | "title-desc";

export const DOC_SORT_LABELS: Record<DocSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  "title-asc": "Title A to Z",
  "title-desc": "Title Z to A",
};

/** Sorts a copy of the list. Docs without a `date` always go last when sorting by date. */
export function sortDocs<T extends DocMeta>(docs: T[], sort: DocSort = "newest"): T[] {
  const byTitle = (a: T, b: T) => a.title.localeCompare(b.title);
  return [...docs].sort((a, b) => {
    if (sort === "title-asc") return byTitle(a, b);
    if (sort === "title-desc") return byTitle(b, a);
    if (a.date !== b.date) {
      if (!a.date) return 1;
      if (!b.date) return -1;
      return sort === "newest" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
    }
    return byTitle(a, b);
  });
}

/**
 * Resolves a link written inside a doc (e.g. `../brand/voice.md#tone`) to a
 * Docs page URL. Returns null for anything that is not another markdown or PDF doc.
 */
export function resolveDocLink(fromSlug: string, href: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//") || href.startsWith("#")) {
    return null;
  }
  const [pathPart, hash] = href.split("#", 2);
  if (!/\.(md|markdown|pdf)$/i.test(pathPart)) return null;
  const base = pathPart.startsWith("/") ? [] : fromSlug.split("/").slice(0, -1);
  const parts = [...base];
  for (const seg of pathPart.replace(/^\/+/, "").split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  if (parts.length === 0) return null;
  parts[parts.length - 1] = parts[parts.length - 1].replace(/\.(md|markdown)$/i, "");
  const slug = parts.join("/");
  return `/docs?doc=${encodeURIComponent(slug)}${hash ? `#${hash}` : ""}`;
}
