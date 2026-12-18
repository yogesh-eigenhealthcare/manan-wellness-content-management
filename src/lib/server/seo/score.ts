import {
  SEO_PILLARS,
  type SeoCategory,
  type SeoCheck,
  type SeoPillar,
  type SeoTodo,
} from "@/types/seo";

const VALUE = { pass: 1, warn: 0.5, fail: 0 } as const;

/** Weighted share of passed checks, 0–100 (warnings count half). Null when nothing applies. */
export function scoreChecks(checks: SeoCheck[]): number | null {
  let total = 0;
  let got = 0;
  for (const c of checks) {
    if (c.status === "na") continue;
    total += c.weight;
    got += c.weight * VALUE[c.status];
  }
  return total ? Math.round((got / total) * 100) : null;
}

export function pillarScores(checks: SeoCheck[]): Record<SeoPillar, number | null> {
  return {
    seo: scoreChecks(checks.filter((c) => c.pillar === "seo")),
    aeo: scoreChecks(checks.filter((c) => c.pillar === "aeo")),
    geo: scoreChecks(checks.filter((c) => c.pillar === "geo")),
  };
}

function mean(values: (number | null)[]): number | null {
  const v = values.filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** Share of a pillar's site score that comes from site-wide checks (robots, llms.txt, organisation…). */
const SITE_SHARE = 0.3;

/**
 * Site score per pillar: the average page score blended with the site-wide checks,
 * so one robots.txt problem still moves the score even with many pages.
 */
export function siteScores(
  pages: { checks: SeoCheck[] }[],
  siteChecks: SeoCheck[]
): { overall: number | null } & Record<SeoPillar, number | null> {
  const out = {} as Record<SeoPillar, number | null>;
  for (const pillar of SEO_PILLARS) {
    const pageAvg = mean(pages.map((p) => scoreChecks(p.checks.filter((c) => c.pillar === pillar))));
    const site = scoreChecks(siteChecks.filter((c) => c.pillar === pillar));
    const blended =
      pageAvg === null ? site : site === null ? pageAvg : pageAvg * (1 - SITE_SHARE) + site * SITE_SHARE;
    out[pillar] = blended === null ? null : Math.round(blended);
  }
  const overall = mean(SEO_PILLARS.map((p) => out[p]));
  return { ...out, overall: overall === null ? null : Math.round(overall) };
}

export function categoryScores(allChecks: SeoCheck[]): Partial<Record<SeoCategory, number | null>> {
  const out: Partial<Record<SeoCategory, number | null>> = {};
  const cats = new Set(allChecks.map((c) => c.category));
  for (const cat of cats) out[cat] = scoreChecks(allChecks.filter((c) => c.category === cat));
  return out;
}

export function countStatuses(allChecks: SeoCheck[]) {
  const counts = { pass: 0, warn: 0, fail: 0 };
  for (const c of allChecks) if (c.status !== "na") counts[c.status] += 1;
  return counts;
}

/**
 * One to-do per failing check, ranked by impact: weight × severity × how many
 * pages it affects (site-wide problems count as affecting every page).
 */
export function buildTodos(
  pages: { path: string; checks: SeoCheck[] }[],
  siteChecks: SeoCheck[],
  limit = 40
): SeoTodo[] {
  const byId = new Map<string, SeoTodo>();
  const pageCount = Math.max(1, pages.length);
  const add = (c: SeoCheck, path: string | null) => {
    if (c.status !== "fail" && c.status !== "warn") return;
    const existing = byId.get(c.id);
    if (!existing) {
      byId.set(c.id, {
        checkId: c.id,
        pillar: c.pillar,
        category: c.category,
        title: c.title,
        status: c.status,
        fix: c.fix,
        detail: c.detail,
        pages: path ? [path] : [],
        siteWide: path === null,
        impact: 0,
      });
      return;
    }
    if (path) existing.pages.push(path);
    if (c.status === "fail" && existing.status === "warn") {
      existing.status = "fail";
      existing.detail = c.detail;
    }
  };
  for (const c of siteChecks) add(c, null);
  for (const p of pages) for (const c of p.checks) add(c, p.path);

  const weightOf = new Map<string, number>();
  for (const c of [...siteChecks, ...pages.flatMap((p) => p.checks)]) weightOf.set(c.id, c.weight);

  for (const t of byId.values()) {
    const reach = t.siteWide ? pageCount : t.pages.length;
    t.impact = Math.round((weightOf.get(t.checkId) ?? 1) * (t.status === "fail" ? 2 : 1) * reach * 10) / 10;
  }
  return Array.from(byId.values())
    .sort((a, b) => b.impact - a.impact || (a.status === "fail" ? -1 : 1))
    .slice(0, limit);
}
