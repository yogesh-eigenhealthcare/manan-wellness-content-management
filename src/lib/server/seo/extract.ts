import { parse, type HTMLElement } from "node-html-parser";
import type { SeoPageType } from "@/types/seo";

/** Everything the checks need from one page's raw HTML (as crawlers see it, without JavaScript). */
export interface PageFacts {
  url: string;
  path: string;
  pageType: SeoPageType;
  lang: string | null;
  title: string | null;
  description: string | null;
  canonical: string | null;
  robotsMeta: string | null;
  hasViewport: boolean;
  og: { title: string | null; description: string | null; image: string | null };
  headings: { level: number; text: string }[];
  h1: string[];
  /** Main-content text, whitespace-normalised. */
  text: string;
  /** Paragraph and list text only, each block ending in a full stop (for readability). */
  proseText: string;
  wordCount: number;
  firstParagraphWords: number | null;
  questionAnswers: { question: string; answerWords: number | null }[];
  images: { src: string; alt: string | null }[];
  links: { href: string; internal: boolean; inMain: boolean }[];
  jsonLd: { types: string[]; nodes: Record<string, unknown>[]; errors: number };
  hasListOrTable: boolean;
  author: { name: string; isPerson: boolean } | null;
  hasReviewer: boolean;
  datePublished: string | null;
  dateModified: string | null;
  statCount: number;
  brandMentioned: boolean;
}

const LEGAL_RE = /(privacy|terms|policy|policies|disclaimer|refund|cookie|legal|cancellation)/i;

export function classifyPage(path: string): SeoPageType {
  const p = path.replace(/\/+$/, "") || "/";
  if (p === "/") return "home";
  if (LEGAL_RE.test(p)) return "legal";
  if (/^\/contact/i.test(p)) return "contact";
  if (/^\/(blog|articles?|resources|news)$/i.test(p)) return "listing";
  if (/^\/(blog|articles?|resources|news)\/[^/]+/i.test(p)) return "article";
  return "page";
}

export const QUESTION_RE =
  /^(what|how|why|when|where|who|whom|which|can|could|is|are|was|do|does|did|should|will|would|may)\b/i;

export function isQuestion(text: string): boolean {
  const t = text.trim();
  return t.endsWith("?") || QUESTION_RE.test(t);
}

export function countWords(text: string): number {
  const words = text.trim().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return words ? words.length : 0;
}

const STAT_RE =
  /\b\d+(?:\.\d+)?\s?%|\b\d+(?:\.\d+)?\s?(?:per\s?cent|percent|million|billion|lakh|crore)\b|\b\d+\s+in\s+\d+\b|\b\d{1,3}(?:,\d{2})*,\d{3}\b/gi;

export function countStats(text: string): number {
  return (text.match(STAT_RE) ?? []).length;
}

function clean(text: string | null | undefined): string | null {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return t || null;
}

function meta(root: HTMLElement, attr: "name" | "property", key: string): string | null {
  const el = root.querySelectorAll(`meta[${attr}]`).find((m) => m.getAttribute(attr)?.toLowerCase() === key);
  return clean(el?.getAttribute("content"));
}

function absolute(href: string, base: string): string | null {
  try {
    const u = new URL(href, base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

/** Collects every object node in a JSON-LD value (handles @graph, arrays and nesting). */
function collectNodes(value: unknown, out: Record<string, unknown>[], depth = 0) {
  if (depth > 12 || value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const v of value) collectNodes(v, out, depth + 1);
    return;
  }
  const obj = value as Record<string, unknown>;
  if ("@type" in obj) out.push(obj);
  for (const v of Object.values(obj)) collectNodes(v, out, depth + 1);
}

export function nodeTypes(node: Record<string, unknown>): string[] {
  const t = node["@type"];
  return (Array.isArray(t) ? t : [t]).filter((x): x is string => typeof x === "string");
}

function parseJsonLd(root: HTMLElement): PageFacts["jsonLd"] {
  const nodes: Record<string, unknown>[] = [];
  let errors = 0;
  for (const script of root.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      collectNodes(JSON.parse(script.rawText), nodes);
    } catch {
      errors += 1;
    }
  }
  const types = Array.from(new Set(nodes.flatMap(nodeTypes)));
  return { types, nodes, errors };
}

const ARTICLE_TYPES = new Set(["Article", "BlogPosting", "NewsArticle", "MedicalWebPage", "WebPage", "MedicalScholarlyArticle"]);

function firstString(value: unknown): string | null {
  if (typeof value === "string") return clean(value);
  if (Array.isArray(value)) return firstString(value[0]);
  return null;
}

function authorOf(nodes: Record<string, unknown>[], metaAuthor: string | null): PageFacts["author"] {
  for (const node of nodes) {
    if (!nodeTypes(node).some((t) => ARTICLE_TYPES.has(t))) continue;
    const raw = Array.isArray(node.author) ? node.author[0] : node.author;
    if (raw && typeof raw === "object") {
      const a = raw as Record<string, unknown>;
      const name = firstString(a.name);
      if (name) return { name, isPerson: nodeTypes(a).includes("Person") };
    } else if (typeof raw === "string" && raw.trim()) {
      return { name: raw.trim(), isPerson: false };
    }
  }
  return metaAuthor ? { name: metaAuthor, isPerson: false } : null;
}

function schemaDate(nodes: Record<string, unknown>[], key: "datePublished" | "dateModified"): string | null {
  for (const node of nodes) {
    const v = firstString(node[key]);
    if (v && !Number.isNaN(Date.parse(v))) return v;
  }
  return null;
}

/** Text of the first content block after a heading (stops at the next heading). */
function answerAfter(heading: HTMLElement): number | null {
  let node = heading.nextElementSibling;
  for (let i = 0; node && i < 4; i += 1, node = node.nextElementSibling) {
    if (/^H[1-6]$/.test(node.tagName)) return null;
    const words = countWords(node.structuredText ?? node.text);
    if (words >= 5) return words;
  }
  return null;
}

export function extractPage(html: string, url: string, brandName: string): PageFacts {
  const root = parse(html, { comment: false });
  const u = new URL(url);
  const head = root.querySelector("head") ?? root;

  const metaAuthor = meta(head, "name", "author");
  const jsonLd = parseJsonLd(root);

  const canonicalEl = root
    .querySelectorAll("link[rel]")
    .find((l) => (l.getAttribute("rel") ?? "").toLowerCase().split(/\s+/).includes("canonical"));

  const images = root.querySelectorAll("img").map((img) => ({
    src: img.getAttribute("src") ?? "",
    alt: img.hasAttribute("alt") ? (img.getAttribute("alt") ?? "") : null,
  }));

  // Main content: <main>, else <article>, else <body>, minus chrome and scripts.
  const mainEl = (root.querySelector("main") ?? root.querySelector("article") ?? root.querySelector("body") ?? root).clone() as HTMLElement;
  const mainLinkSet = new Set(
    mainEl
      .querySelectorAll("a[href]")
      .map((a) => absolute(a.getAttribute("href") ?? "", url))
      .filter(Boolean) as string[]
  );
  mainEl.querySelectorAll("script,style,noscript,template,svg,nav,header,footer,iframe,form").forEach((n) => n.remove());
  const text = (mainEl.structuredText ?? mainEl.text).replace(/\s+/g, " ").trim();

  const headingEls = mainEl.querySelectorAll("h1,h2,h3,h4,h5,h6");
  const allH1 = root.querySelectorAll("h1").map((h) => clean(h.text)).filter(Boolean) as string[];
  const headings = headingEls
    .map((h) => ({ level: Number(h.tagName.slice(1)), text: clean(h.text) ?? "" }))
    .filter((h) => h.text);

  const questionAnswers = headingEls
    .filter((h) => h.tagName !== "H1" && isQuestion(clean(h.text) ?? ""))
    .map((h) => ({ question: clean(h.text) ?? "", answerWords: answerAfter(h) }));

  const proseText = mainEl
    .querySelectorAll("p, li")
    .map((el) => (clean(el.text) ?? "").replace(/([^.!?])$/, "$1."))
    .filter((t) => countWords(t) >= 3)
    .join(" ");

  const firstP = mainEl.querySelectorAll("p").find((p) => countWords(p.text) >= 8);

  const links: PageFacts["links"] = [];
  const seen = new Set<string>();
  for (const a of root.querySelectorAll("a[href]")) {
    const href = absolute(a.getAttribute("href") ?? "", url);
    if (!href || seen.has(href)) continue;
    seen.add(href);
    const host = new URL(href).hostname.replace(/^www\./, "");
    links.push({
      href,
      internal: host === u.hostname.replace(/^www\./, ""),
      inMain: mainLinkSet.has(href),
    });
  }

  const reviewerInSchema = jsonLd.nodes.some((n) => n.reviewedBy || n.reviewer);
  const reviewerInText = /\b(medically\s+reviewed|clinically\s+reviewed|reviewed\s+by)\b/i.test(text);

  return {
    url,
    path: u.pathname || "/",
    pageType: classifyPage(u.pathname),
    lang: clean(root.querySelector("html")?.getAttribute("lang")),
    title: clean(head.querySelector("title")?.text),
    description: meta(head, "name", "description"),
    canonical: canonicalEl ? absolute(canonicalEl.getAttribute("href") ?? "", url) : null,
    robotsMeta: meta(head, "name", "robots"),
    hasViewport: Boolean(meta(head, "name", "viewport")),
    og: {
      title: meta(head, "property", "og:title"),
      description: meta(head, "property", "og:description"),
      image: meta(head, "property", "og:image"),
    },
    headings,
    h1: allH1,
    text,
    proseText,
    wordCount: countWords(text),
    firstParagraphWords: firstP ? countWords(firstP.text) : null,
    questionAnswers,
    images,
    links,
    jsonLd,
    hasListOrTable: Boolean(mainEl.querySelector("ul li, ol li, table")),
    author: authorOf(jsonLd.nodes, metaAuthor),
    hasReviewer: reviewerInSchema || reviewerInText,
    datePublished: schemaDate(jsonLd.nodes, "datePublished") ?? meta(head, "property", "article:published_time"),
    dateModified: schemaDate(jsonLd.nodes, "dateModified") ?? meta(head, "property", "article:modified_time"),
    statCount: countStats(text),
    brandMentioned: text.toLowerCase().includes(brandName.toLowerCase()),
  };
}

/** Flesch reading ease (higher = easier; 60+ is plain English). */
export function readingEase(text: string): number | null {
  const sentences = text.split(/[.!?]+(?:\s|$)/).filter((s) => countWords(s) > 0);
  const words = text.match(/[A-Za-z]+/g) ?? [];
  if (words.length < 100 || sentences.length === 0) return null;
  const syllables = words.reduce((sum, w) => sum + syllableCount(w), 0);
  const score = 206.835 - 1.015 * (words.length / sentences.length) - 84.6 * (syllables / words.length);
  return Math.round(score);
}

function syllableCount(word: string): number {
  const w = word.toLowerCase().replace(/e$/, "");
  const groups = w.match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 0);
}

/** Word 5-gram shingles for near-duplicate detection. */
export function shingles(text: string): Set<string> {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const out = new Set<string>();
  for (let i = 0; i + 5 <= words.length; i += 1) out.add(words.slice(i, i + 5).join(" "));
  return out;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  for (const s of small) if (large.has(s)) inter += 1;
  return inter / (a.size + b.size - inter);
}
