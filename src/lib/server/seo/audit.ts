import type { AiCrawlerAccess, PageSpeedResult, SeoAudit, SeoPage } from "@/types/seo";
import { pageChecks, siteChecks } from "./checks";
import type { SeoConfig } from "./config";
import { extractPage, jaccard, shingles, type PageFacts } from "./extract";
import { fetchPageSpeed } from "./pagespeed";
import { AI_BOTS, isAllowed, parseRobots, type RobotsFile } from "./robots";
import { buildTodos, categoryScores, countStatuses, pillarScores, siteScores } from "./score";

const AUDIT_UA = "Mozilla/5.0 (compatible; MananStudioSEOAudit/1.0)";
const MAX_PAGES = 60;
const MAX_LINK_CHECKS = 150;
/** Reuse a page's previous PageSpeed result for this long when there's no time to re-run it. */
const PAGESPEED_REUSE_MS = 45 * 86_400_000;

export interface FetchResult {
  status: number | null;
  finalUrl: string | null;
  ms: number | null;
  body: string | null;
  contentType: string | null;
  location: string | null;
  error?: string;
}

async function fetchText(
  url: string,
  opts: { userAgent?: string; timeoutMs?: number; redirect?: RequestRedirect; method?: "GET" | "HEAD" } = {}
): Promise<FetchResult> {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      method: opts.method ?? "GET",
      redirect: opts.redirect ?? "follow",
      headers: { "User-Agent": opts.userAgent ?? AUDIT_UA, Accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
      cache: "no-store",
    });
    const body = opts.method === "HEAD" ? null : await res.text();
    return {
      status: res.status,
      finalUrl: res.url || url,
      ms: Date.now() - started,
      body,
      contentType: res.headers.get("content-type"),
      location: res.headers.get("location"),
    };
  } catch (err) {
    return {
      status: null,
      finalUrl: null,
      ms: null,
      body: null,
      contentType: null,
      location: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Runs `fn` over items with at most `limit` in flight. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

export interface SitemapEntry {
  loc: string;
  lastmod: string | null;
}

export function parseSitemap(xml: string): { urls: SitemapEntry[]; sitemaps: string[] } {
  const decode = (s: string) =>
    s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
  const urls: SitemapEntry[] = [];
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
    const loc = m[1].match(/<loc>([\s\S]*?)<\/loc>/i)?.[1];
    if (!loc) continue;
    const lastmod = m[1].match(/<lastmod>([\s\S]*?)<\/lastmod>/i)?.[1];
    urls.push({ loc: decode(loc), lastmod: lastmod ? decode(lastmod) : null });
  }
  const sitemaps: string[] = [];
  for (const m of xml.matchAll(/<sitemap>([\s\S]*?)<\/sitemap>/gi)) {
    const loc = m[1].match(/<loc>([\s\S]*?)<\/loc>/i)?.[1];
    if (loc) sitemaps.push(decode(loc));
  }
  return { urls, sitemaps };
}

function isHtmlBody(r: FetchResult) {
  return /<html|<!doctype html/i.test((r.body ?? "").slice(0, 500));
}

/** Firestore-safe id for a page path ("/" → "home"). */
export function pageId(path: string): string {
  const clean = path.replace(/^\/+|\/+$/g, "");
  return clean ? clean.replace(/[^A-Za-z0-9-]+/g, "_").slice(0, 200) : "home";
}

const TYPE_ORDER = { home: 0, page: 1, article: 2, listing: 3, contact: 4, legal: 5 } as const;

export interface AuditOutput {
  audit: SeoAudit;
  pages: SeoPage[];
  warnings: string[];
}

export async function runAudit(
  cfg: SeoConfig,
  opts: { deadline: number; previousPagespeed: Map<string, PageSpeedResult>; today: string }
): Promise<AuditOutput> {
  const started = Date.now();
  const warnings: string[] = [];
  const site = cfg.siteUrl;

  // ---- robots.txt, sitemap, llms.txt, http→https ----
  const [robotsRes, llmsRes, httpRes] = await Promise.all([
    fetchText(`${site}/robots.txt`),
    fetchText(`${site}/llms.txt`),
    fetchText(site.replace(/^https:/, "http:") + "/", { redirect: "manual" }),
  ]);
  const robotsFound = robotsRes.status === 200 && !isHtmlBody(robotsRes) && Boolean(robotsRes.body?.trim());
  const robots: RobotsFile = robotsFound ? parseRobots(robotsRes.body ?? "") : { groups: [], sitemaps: [] };

  const sitemapUrls = robots.sitemaps.length ? robots.sitemaps : [`${site}/sitemap.xml`];
  let entries: SitemapEntry[] = [];
  let sitemapFound = false;
  for (const sm of sitemapUrls.slice(0, 3)) {
    const res = await fetchText(sm);
    if (res.status !== 200 || !res.body) continue;
    sitemapFound = true;
    const parsed = parseSitemap(res.body);
    entries.push(...parsed.urls);
    for (const child of parsed.sitemaps.slice(0, 10)) {
      const c = await fetchText(child);
      if (c.status === 200 && c.body) entries.push(...parseSitemap(c.body).urls);
    }
  }
  const seenLoc = new Set<string>();
  entries = entries.filter((e) => (seenLoc.has(e.loc) ? false : (seenLoc.add(e.loc), true)));
  if (!entries.length) {
    warnings.push("No URLs found in the sitemap; auditing the homepage only.");
    entries = [{ loc: `${site}/`, lastmod: null }];
  }
  if (entries.length > MAX_PAGES) {
    warnings.push(`Sitemap has ${entries.length} URLs; auditing the first ${MAX_PAGES}.`);
    entries = entries.slice(0, MAX_PAGES);
  }

  const llmsFound = llmsRes.status === 200 && !isHtmlBody(llmsRes) && Boolean(llmsRes.body?.trim());
  const llmsBody = llmsFound ? (llmsRes.body ?? "") : "";
  const httpsRedirects =
    httpRes.status === null
      ? null
      : httpRes.status >= 300 && httpRes.status < 400 && (httpRes.location ?? "").startsWith("https://");

  // ---- fetch + parse every page ----
  const crawled = await mapLimit(entries, 5, async (entry) => {
    const res = await fetchText(entry.loc);
    const facts = res.body && isHtmlBody(res) ? extractPage(res.body, res.finalUrl ?? entry.loc, cfg.brandName) : null;
    return { entry, res, facts };
  });

  // ---- AI crawler access ----
  const home = crawled.find((c) => c.facts?.pageType === "home")?.facts ?? crawled[0]?.facts ?? null;
  const aiCrawlers: AiCrawlerAccess[] = await Promise.all(
    AI_BOTS.map(async (bot) => {
      const allowedByRobots = robotsFound ? isAllowed(robots, bot.token, "/") : true;
      let httpStatus: number | null = null;
      if (bot.userAgent) {
        const r = await fetchText(`${site}/`, { userAgent: bot.userAgent, timeoutMs: 10_000 });
        httpStatus = r.status;
      }
      return { bot: bot.token, owner: bot.owner, purpose: bot.purpose, allowedByRobots, httpStatus };
    })
  );

  // ---- links ----
  const knownStatus = new Map<string, number | null>();
  for (const c of crawled) {
    knownStatus.set(c.entry.loc, c.res.status);
    if (c.res.finalUrl) knownStatus.set(c.res.finalUrl, c.res.status);
  }
  const toCheck = new Map<string, boolean>();
  for (const c of crawled) {
    for (const l of c.facts?.links ?? []) {
      if (!knownStatus.has(l.href) && !knownStatus.has(l.href.replace(/\/$/, ""))) toCheck.set(l.href, l.internal);
    }
  }
  const linkList = Array.from(toCheck.entries()).slice(0, MAX_LINK_CHECKS);
  if (toCheck.size > MAX_LINK_CHECKS) warnings.push(`Checked the first ${MAX_LINK_CHECKS} of ${toCheck.size} links.`);
  await mapLimit(linkList, 8, async ([href]) => {
    let r = await fetchText(href, { method: "HEAD", timeoutMs: 10_000 });
    if (r.status === null || r.status === 405 || r.status === 403 || r.status === 501) {
      r = await fetchText(href, { timeoutMs: 12_000 });
    }
    knownStatus.set(href, r.status);
  });
  const isBroken = (href: string, internal: boolean) => {
    const st = knownStatus.get(href) ?? knownStatus.get(href.replace(/\/$/, ""));
    if (st === undefined) return false;
    // External sites often block bots (403/429/999); only count clear "gone" answers.
    return internal ? st === null || st >= 400 : st === 404 || st === 410;
  };

  // ---- duplicates ----
  const byTitle = new Map<string, string>();
  const byDesc = new Map<string, string>();
  const shingleSets = crawled.map((c) => (c.facts && c.facts.wordCount >= 80 ? shingles(c.facts.text) : new Set<string>()));
  const nearDup = new Map<number, { path: string; similarity: number }>();
  for (let i = 0; i < crawled.length; i += 1) {
    for (let j = i + 1; j < crawled.length; j += 1) {
      const sim = jaccard(shingleSets[i], shingleSets[j]);
      if (sim < 0.8) continue;
      const a = crawled[i].facts!;
      const b = crawled[j].facts!;
      // Flag the later / "copy"-looking one; keep the other as the original.
      const [dupIdx, origPath] = /copy/i.test(a.path) && !/copy/i.test(b.path) ? [i, b.path] : [j, a.path];
      const prev = nearDup.get(dupIdx);
      if (!prev || prev.similarity < sim) nearDup.set(dupIdx, { path: origPath, similarity: sim });
    }
  }

  // ---- PageSpeed (slowest part; stop before the deadline) ----
  const psOrder = crawled
    .map((c, i) => ({ i, type: c.facts?.pageType ?? "legal" }))
    .filter(({ i }) => crawled[i].res.status === 200)
    .sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type]);
  const pagespeed = new Map<number, PageSpeedResult>();
  let psFresh = 0;
  let psErrors = 0;
  let psFirstError = null as string | null;
  await mapLimit(psOrder, 4, async ({ i }) => {
    const remaining = opts.deadline - Date.now();
    if (remaining < 25_000) return;
    try {
      pagespeed.set(i, await fetchPageSpeed(crawled[i].entry.loc, cfg.pagespeedKey, Math.min(90_000, remaining - 5_000)));
      psFresh += 1;
    } catch (err) {
      psErrors += 1;
      psFirstError ??= err instanceof Error ? err.message : String(err);
    }
  });
  let psReused = 0;
  crawled.forEach((c, i) => {
    if (pagespeed.has(i)) return;
    const prev = opts.previousPagespeed.get(pageId(new URL(c.entry.loc).pathname));
    if (prev && Date.now() - Date.parse(prev.fetchedAt) < PAGESPEED_REUSE_MS) {
      pagespeed.set(i, prev);
      psReused += 1;
    }
  });
  if (psErrors) warnings.push(`PageSpeed failed for ${psErrors} page(s): ${psFirstError?.slice(0, 200)}`);
  const psMissing = psOrder.length - psFresh - psReused;
  if (psMissing > 0 && !psErrors) warnings.push(`PageSpeed skipped ${psMissing} page(s) to stay within the time limit.`);

  // ---- checks per page ----
  const pages: SeoPage[] = crawled.map((c, i) => {
    const path = new URL(c.entry.loc).pathname || "/";
    const facts: PageFacts =
      c.facts ?? extractPage("<html><head></head><body></body></html>", c.entry.loc, cfg.brandName);
    const t = facts.title?.toLowerCase();
    const d = facts.description?.toLowerCase();
    const dupTitle = t ? byTitle.get(t) ?? null : null;
    const dupDesc = d ? byDesc.get(d) ?? null : null;
    if (t && !dupTitle) byTitle.set(t, path);
    if (d && !dupDesc) byDesc.set(d, path);

    const broken = (c.facts?.links ?? [])
      .filter((l) => isBroken(l.href, l.internal))
      .map((l) => ({ url: l.href, status: knownStatus.get(l.href) ?? null, internal: l.internal }));

    const checks = pageChecks({
      facts,
      sitemapUrl: c.entry.loc,
      httpStatus: c.res.status,
      finalUrl: c.res.finalUrl,
      responseMs: c.res.ms,
      duplicateTitleOf: dupTitle,
      duplicateDescriptionOf: dupDesc,
      nearDuplicateOf: nearDup.get(i) ?? null,
      brokenLinks: broken,
      pagespeed: pagespeed.get(i) ?? null,
      brandName: cfg.brandName,
      today: opts.today,
    });
    return {
      id: pageId(path),
      url: c.entry.loc,
      path,
      pageType: facts.pageType,
      httpStatus: c.res.status,
      finalUrl: c.res.finalUrl,
      responseMs: c.res.ms,
      title: facts.title,
      description: facts.description,
      h1: facts.h1.slice(0, 5),
      canonical: facts.canonical,
      wordCount: facts.wordCount,
      schemaTypes: facts.jsonLd.types.slice(0, 30),
      ogImage: facts.og.image,
      imagesTotal: facts.images.length,
      imagesMissingAlt: facts.images.filter((im) => im.alt === null).length,
      questionHeadings: facts.questionAnswers.length,
      brokenLinks: broken.slice(0, 20).map(({ url, status }) => ({ url, status })),
      lastmod: c.entry.lastmod,
      scores: pillarScores(checks),
      checks,
      pagespeed: pagespeed.get(i) ?? null,
      auditDate: opts.today,
    };
  });

  const site_ = siteChecks({
    siteUrl: site,
    robotsFound,
    robotsListsSitemap: robots.sitemaps.length > 0,
    sitemapFound,
    sitemapUrlCount: sitemapFound ? entries.length : 0,
    sitemapWithLastmod: entries.filter((e) => e.lastmod).length,
    httpsRedirects,
    aiCrawlers,
    llms: {
      found: llmsFound,
      bytes: llmsBody.length,
      links: (llmsBody.match(/\]\(https?:\/\/[^)]+\)|https?:\/\/\S+/g) ?? []).length,
      hasHeading: /^#\s+\S/m.test(llmsBody),
    },
    home,
  });

  const allChecks = [...site_, ...pages.flatMap((p) => p.checks)];
  pages.sort((a, b) => TYPE_ORDER[a.pageType] - TYPE_ORDER[b.pageType] || a.path.localeCompare(b.path));

  const audit: SeoAudit = {
    date: opts.today,
    siteUrl: site,
    pageCount: pages.length,
    scores: siteScores(pages, site_),
    categories: categoryScores(allChecks),
    counts: countStatuses(allChecks),
    siteChecks: site_,
    todos: buildTodos(pages, site_),
    aiCrawlers,
    llmsTxt: {
      found: llmsFound,
      bytes: llmsBody.length,
      links: (llmsBody.match(/\]\(https?:\/\/[^)]+\)|https?:\/\/\S+/g) ?? []).length,
    },
    pagespeedPages: pagespeed.size,
    durationMs: Date.now() - started,
  };
  return { audit, pages, warnings };
}
