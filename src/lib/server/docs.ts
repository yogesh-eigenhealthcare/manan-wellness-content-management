import { promises as fs } from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import {
  DEFAULT_DOC_CATEGORY,
  isPdfSlug,
  sortDocs,
  type DocFull,
  type DocMeta,
} from "@/lib/docs/types";

/** Markdown and PDF docs live in the repo, next to the code: src/contents. */
export const DOCS_DIR = path.join(process.cwd(), "src", "contents");

const EXTENSIONS = [".md", ".markdown"];
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9 ._()&,'+-]*$/;
const MAX_DEPTH = 4;

/** Slug segments may not start with "." or "_" and may not contain "..". */
export function isValidDocSlug(slug: string): boolean {
  const parts = slug.split("/");
  return (
    slug.length > 0 &&
    slug.length <= 200 &&
    parts.length <= MAX_DEPTH + 1 &&
    parts.every((p) => SEGMENT.test(p) && !p.includes(".."))
  );
}

function asString(v: unknown): string | null {
  if (typeof v === "string" && v.trim()) return v.trim();
  if (typeof v === "number") return String(v);
  return null;
}

function asDate(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = asString(v);
  return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

function prettify(name: string): string {
  const words = name.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Parses one markdown file's text. Pure, so it can be unit tested. */
export function parseDoc(slug: string, raw: string): DocFull & { draft: boolean } {
  // Pass an options object so gray-matter does not cache by file contents.
  const { data, content } = matter(raw, {});
  const parts = slug.split("/");
  const heading = content.match(/^#\s+(.+?)\s*#*\s*$/m)?.[1];
  const tagsRaw = Array.isArray(data.tags)
    ? data.tags
    : typeof data.tags === "string"
      ? data.tags.split(",")
      : [];
  return {
    slug,
    type: "markdown",
    title: asString(data.title) ?? heading ?? prettify(parts[parts.length - 1]),
    description: asString(data.description) ?? asString(data.summary),
    category:
      asString(data.category) ?? (parts.length > 1 ? prettify(parts[0]) : DEFAULT_DOC_CATEGORY),
    date: asDate(data.date),
    tags: tagsRaw.map((t: unknown) => asString(t)).filter((t: string | null): t is string => !!t),
    draft: data.draft === true,
    content,
  };
}

/**
 * Describes a PDF. Its title comes from the file name unless a sidecar file
 * ("guide.pdf.md") supplies frontmatter.
 */
export function parsePdfDoc(slug: string, sidecar: string | null): DocFull & { draft: boolean } {
  const { data } = matter(sidecar ?? "", {});
  const doc = parseDoc(slug, sidecar ?? "");
  const fileName = slug.split("/").pop() ?? slug;
  return {
    ...doc,
    type: "pdf",
    title: asString(data.title) ?? prettify(fileName.replace(/\.pdf$/i, "")),
    content: "",
  };
}

async function walk(dir: string, prefix: string, depth: number, out: string[]): Promise<void> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return;
    throw err;
  }
  for (const e of entries) {
    if (e.name.startsWith(".") || e.name.startsWith("_")) continue;
    if (e.isDirectory() && depth < MAX_DEPTH) {
      await walk(path.join(dir, e.name), `${prefix}${e.name}/`, depth + 1, out);
    } else if (e.isFile()) {
      if (isPdfSlug(e.name)) {
        out.push(`${prefix}${e.name}`);
        continue;
      }
      const ext = EXTENSIONS.find((x) => e.name.toLowerCase().endsWith(x));
      if (ext) out.push(`${prefix}${e.name.slice(0, -ext.length)}`);
    }
  }
}

function stripContent(doc: DocFull & { draft: boolean }): DocMeta {
  const { content: _content, draft: _draft, ...meta } = doc;
  return meta;
}

/** Every non-draft doc, newest first. */
export async function listDocs(): Promise<DocMeta[]> {
  const slugs: string[] = [];
  await walk(DOCS_DIR, "", 0, slugs);
  const docs = await Promise.all(
    // A PDF and its sidecar share a slug, so list it once.
    [...new Set(slugs)].filter(isValidDocSlug).map(async (slug) => {
      const doc = await readDocFile(slug);
      return doc && !doc.draft ? stripContent(doc) : null;
    })
  );
  return sortDocs(docs.filter((d): d is DocMeta => d !== null), "newest");
}

async function readDocFile(slug: string): Promise<(DocFull & { draft: boolean }) | null> {
  if (!isValidDocSlug(slug)) return null;
  if (isPdfSlug(slug)) {
    const file = path.resolve(DOCS_DIR, slug);
    if (!file.startsWith(DOCS_DIR + path.sep)) return null;
    try {
      if (!(await fs.stat(file)).isFile()) return null;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
    return parsePdfDoc(slug, await readMarkdown(slug));
  }
  const raw = await readMarkdown(slug);
  return raw === null ? null : parseDoc(slug, raw);
}

/** Text of `<slug>.md` (or `.markdown`), or null if there is none. */
async function readMarkdown(slug: string): Promise<string | null> {
  for (const ext of EXTENSIONS) {
    const file = path.resolve(DOCS_DIR, `${slug}${ext}`);
    // Defence in depth: never read outside src/contents.
    if (!file.startsWith(DOCS_DIR + path.sep)) return null;
    try {
      return await fs.readFile(file, "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
  }
  return null;
}

/** One doc (with its markdown body, if any), or null if missing or a draft. */
export async function readDoc(slug: string): Promise<DocFull | null> {
  const doc = await readDocFile(slug);
  if (!doc || doc.draft) return null;
  const { draft: _draft, ...full } = doc;
  return full;
}

/** The bytes of a PDF doc, or null if it is missing, a draft or not a PDF. */
export async function readPdf(slug: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const doc = await readDoc(slug);
  if (doc?.type !== "pdf") return null;
  return new Uint8Array(await fs.readFile(path.resolve(DOCS_DIR, slug)));
}
