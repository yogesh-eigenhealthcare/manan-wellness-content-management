import { describe, expect, it } from "vitest";
import type { SeoCheck } from "@/types/seo";
import { engineRows } from "./aiReferrals";
import { pageId, parseSitemap } from "./audit";
import { pageChecks, siteChecks, type PageCheckInput } from "./checks";
import { classifyPage, countStats, extractPage, isQuestion, jaccard, shingles } from "./extract";
import { parsePageSpeed } from "./pagespeed";
import { isAllowed, parseRobots } from "./robots";
import { buildTodos, scoreChecks, siteScores } from "./score";
import { pickSite } from "./searchConsole";

const ARTICLE_HTML = `<!doctype html><html lang="en"><head>
<title>Anxiety Care: Panic, Coping &amp; Therapy Support | Manan Wellness</title>
<meta name="description" content="Understand anxiety and panic, learn self-help ways to cope, and connect with psychologists for online therapy in India.">
<meta name="viewport" content="width=device-width">
<link rel="canonical" href="https://mananwellness.com/blog/anxiety-care">
<meta property="og:title" content="Anxiety"><meta property="og:description" content="d"><meta property="og:image" content="/og.png">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[
 {"@type":"MedicalWebPage","headline":"Anxiety Care","datePublished":"2026-06-01","dateModified":"2026-11-01",
  "author":{"@type":"Person","name":"Dr. A Sharma"},"reviewedBy":{"@type":"Person","name":"Dr. B"}},
 {"@type":"FAQPage","mainEntity":[]},{"@type":"BreadcrumbList"}]}</script>
<script type="application/ld+json">{broken json</script>
</head><body><nav><a href="/">Home</a></nav><main>
<h1>Anxiety Care</h1>
<p>Anxiety is a natural response to stress that affects about 1 in 7 people and 45% of young adults in India.</p>
<h2>What is anxiety?</h2>
<p>Anxiety is a feeling of worry, nervousness or unease about something with an uncertain outcome. It becomes a problem when it is frequent, intense and gets in the way of daily life, work or relationships, and lasts for weeks.</p>
<h2>How can I calm a panic attack?</h2>
<ul><li>Breathe slowly</li><li>Ground yourself</li></ul>
<h4>Skipped level</h4>
<img src="/a.png" alt="Anxiety"><img src="/b.png">
<a href="/blog/stress-and-sleep">Stress</a> <a href="/blog/mood-care">Mood</a>
<a href="https://www.who.int/news-room/fact-sheets/detail/anxiety-disorders">WHO</a>
<p>Manan Wellness connects you with licensed psychologists.</p>
</main><footer>Footer text</footer></body></html>`;

describe("robots.txt", () => {
  const robots = parseRobots(`
User-agent: *
Allow: /
Disallow: /api/

User-agent: GPTBot
User-agent: CCBot
Disallow: /

User-agent: PerplexityBot
Disallow: /private
Allow: /private/public$

Sitemap: https://mananwellness.com/sitemap.xml
`);

  it("uses the bot's own group, else *", () => {
    expect(isAllowed(robots, "OAI-SearchBot", "/")).toBe(true);
    expect(isAllowed(robots, "OAI-SearchBot", "/api/x")).toBe(false);
    expect(isAllowed(robots, "GPTBot", "/")).toBe(false);
    expect(isAllowed(robots, "Mozilla/5.0 ... CCBot/2.0", "/blog")).toBe(false);
  });

  it("applies longest match and $ anchors", () => {
    expect(isAllowed(robots, "PerplexityBot", "/private/x")).toBe(false);
    expect(isAllowed(robots, "PerplexityBot", "/private/public")).toBe(true);
    expect(isAllowed(robots, "PerplexityBot", "/api/x")).toBe(true); // own group has no /api rule
  });

  it("collects sitemaps and treats empty Disallow as allow-all", () => {
    expect(robots.sitemaps).toEqual(["https://mananwellness.com/sitemap.xml"]);
    expect(isAllowed(parseRobots("User-agent: *\nDisallow:"), "ClaudeBot", "/")).toBe(true);
  });
});

describe("page extraction", () => {
  const f = extractPage(ARTICLE_HTML, "https://mananwellness.com/blog/anxiety-care", "Manan Wellness");

  it("reads meta, headings and schema", () => {
    expect(f.pageType).toBe("article");
    expect(f.title).toContain("Anxiety Care");
    expect(f.canonical).toBe("https://mananwellness.com/blog/anxiety-care");
    expect(f.h1).toEqual(["Anxiety Care"]);
    expect(f.jsonLd.types).toEqual(expect.arrayContaining(["MedicalWebPage", "FAQPage", "BreadcrumbList", "Person"]));
    expect(f.jsonLd.errors).toBe(1);
    expect(f.author).toEqual({ name: "Dr. A Sharma", isPerson: true });
    expect(f.hasReviewer).toBe(true);
    expect(f.dateModified).toBe("2026-11-01");
  });

  it("finds question headings and the answer under them", () => {
    expect(f.questionAnswers.map((q) => q.question)).toEqual(["What is anxiety?", "How can I calm a panic attack?"]);
    expect(f.questionAnswers[0].answerWords).toBeGreaterThanOrEqual(25);
  });

  it("excludes nav/footer from content and spots links, images and stats", () => {
    expect(f.text).not.toContain("Footer text");
    expect(f.images.filter((i) => i.alt === null)).toHaveLength(1);
    expect(f.links.filter((l) => l.internal && l.inMain).length).toBeGreaterThanOrEqual(2);
    expect(f.statCount).toBeGreaterThanOrEqual(2);
    expect(f.brandMentioned).toBe(true);
  });

  it("classifies pages and questions", () => {
    expect(classifyPage("/")).toBe("home");
    expect(classifyPage("/blog")).toBe("listing");
    expect(classifyPage("/legal/cancellation_and_refund_policy")).toBe("legal");
    expect(classifyPage("/contact")).toBe("contact");
    expect(classifyPage("/about")).toBe("page");
    expect(isQuestion("How You Can Care for Yourself")).toBe(true);
    expect(isQuestion("Self help")).toBe(false);
    expect(countStats("Affects 1 in 7 people, 12% of teens and 1,20,000 adults")).toBe(3);
  });

  it("detects near-duplicate text", () => {
    const a = shingles("one two three four five six seven eight nine ten eleven twelve");
    const b = shingles("one two three four five six seven eight nine ten eleven twelve");
    const c = shingles("completely different words that share nothing with the others here");
    expect(jaccard(a, b)).toBe(1);
    expect(jaccard(a, c)).toBe(0);
  });
});

function baseInput(overrides: Partial<PageCheckInput> = {}): PageCheckInput {
  return {
    facts: extractPage(ARTICLE_HTML, "https://mananwellness.com/blog/anxiety-care", "Manan Wellness"),
    sitemapUrl: "https://mananwellness.com/blog/anxiety-care",
    httpStatus: 200,
    finalUrl: "https://mananwellness.com/blog/anxiety-care",
    responseMs: 300,
    duplicateTitleOf: null,
    duplicateDescriptionOf: null,
    nearDuplicateOf: null,
    brokenLinks: [],
    pagespeed: null,
    brandName: "Manan Wellness",
    today: "2026-12-18",
    ...overrides,
  };
}

const byId = (checks: SeoCheck[], id: string) => checks.find((c) => c.id === id)!;

describe("checks", () => {
  it("scores a well-built article", () => {
    const checks = pageChecks(baseInput());
    expect(byId(checks, "meta.title").status).toBe("pass");
    expect(byId(checks, "structure.h1").status).toBe("pass");
    expect(byId(checks, "structure.heading-order").status).toBe("warn");
    expect(byId(checks, "quality.alt").status).toBe("warn");
    expect(byId(checks, "quality.structured-data").status).toBe("fail"); // one broken JSON-LD block
    expect(byId(checks, "aeo.author").status).toBe("pass");
    expect(byId(checks, "aeo.reviewer").status).toBe("pass");
    expect(byId(checks, "aeo.question-headings").status).toBe("pass");
    expect(byId(checks, "geo.citations").status).toBe("pass");
    expect(byId(checks, "geo.freshness").status).toBe("pass");
    expect(byId(checks, "speed.performance").status).toBe("na");
  });

  it("flags duplicates, broken links, errors and copies", () => {
    const checks = pageChecks(
      baseInput({
        sitemapUrl: "https://mananwellness.com/blog/doctor-onboarding-guide-copy",
        duplicateTitleOf: "/blog/doctor-onboarding-guide",
        nearDuplicateOf: { path: "/blog/doctor-onboarding-guide", similarity: 0.97 },
        brokenLinks: [{ url: "https://mananwellness.com/old", status: 404, internal: true }],
        httpStatus: 500,
        responseMs: 2500,
      })
    );
    expect(byId(checks, "meta.title-unique").status).toBe("fail");
    expect(byId(checks, "quality.duplicate").status).toBe("fail");
    expect(byId(checks, "links.broken").status).toBe("fail");
    expect(byId(checks, "server.status").status).toBe("fail");
    expect(byId(checks, "server.response").status).toBe("fail");
    expect(byId(checks, "meta.canonical").status).toBe("warn");
  });

  it("checks AI crawler access site-wide", () => {
    const checks = siteChecks({
      siteUrl: "https://mananwellness.com",
      robotsFound: true,
      robotsListsSitemap: true,
      sitemapFound: true,
      sitemapUrlCount: 16,
      sitemapWithLastmod: 4,
      httpsRedirects: true,
      aiCrawlers: [
        { bot: "OAI-SearchBot", owner: "ChatGPT", purpose: "search", allowedByRobots: false, httpStatus: 200 },
        { bot: "GPTBot", owner: "OpenAI", purpose: "training", allowedByRobots: true, httpStatus: 403 },
      ],
      llms: { found: true, bytes: 3000, links: 10, hasHeading: true },
      home: null,
    });
    expect(byId(checks, "geo.ai-crawlers").status).toBe("fail");
    expect(byId(checks, "geo.ai-fetch").status).toBe("fail");
    expect(byId(checks, "geo.llms-txt").status).toBe("pass");
    expect(byId(checks, "geo.sitemap-lastmod").status).toBe("warn");
    expect(byId(checks, "site.org-schema").status).toBe("fail");
  });
});

describe("scoring", () => {
  const c = (id: string, status: SeoCheck["status"], weight = 1, pillar: SeoCheck["pillar"] = "seo"): SeoCheck => ({
    id,
    pillar,
    category: "meta",
    title: id,
    status,
    weight,
    detail: "",
    fix: "",
  });

  it("weights warnings as half and ignores n/a", () => {
    expect(scoreChecks([c("a", "pass", 2), c("b", "warn", 2), c("c", "na", 3)])).toBe(75);
    expect(scoreChecks([c("a", "na")])).toBeNull();
  });

  it("blends page averages with site-wide checks", () => {
    const pages = [{ checks: [c("a", "pass")] }, { checks: [c("a", "fail")] }];
    const scores = siteScores(pages, [c("s", "pass")]);
    expect(scores.seo).toBe(65); // 50 × 0.7 + 100 × 0.3
    expect(scores.aeo).toBeNull();
    expect(scores.overall).toBe(65);
  });

  it("groups to-dos by check and ranks by impact", () => {
    const todos = buildTodos(
      [
        { path: "/a", checks: [c("x", "warn", 1), c("y", "fail", 3)] },
        { path: "/b", checks: [c("x", "warn", 1)] },
      ],
      [c("site", "warn", 2)]
    );
    expect(todos.map((t) => t.checkId)).toEqual(["y", "site", "x"]);
    expect(todos.find((t) => t.checkId === "x")!.pages).toEqual(["/a", "/b"]);
    expect(todos.find((t) => t.checkId === "site")!.siteWide).toBe(true);
  });
});

describe("helpers", () => {
  it("parses sitemaps and sitemap indexes", () => {
    const xml = `<urlset><url><loc>https://x.com/</loc><lastmod>2026-12-01</lastmod></url><url><loc>https://x.com/a?b=1&amp;c=2</loc></url></urlset>`;
    expect(parseSitemap(xml).urls).toEqual([
      { loc: "https://x.com/", lastmod: "2026-12-01" },
      { loc: "https://x.com/a?b=1&c=2", lastmod: null },
    ]);
    expect(parseSitemap(`<sitemapindex><sitemap><loc>https://x.com/s1.xml</loc></sitemap></sitemapindex>`).sitemaps).toEqual([
      "https://x.com/s1.xml",
    ]);
  });

  it("makes Firestore-safe page ids", () => {
    expect(pageId("/")).toBe("home");
    expect(pageId("/blog/anxiety-care")).toBe("blog_anxiety-care");
    expect(pageId("/legal/cancellation_and_refund_policy/")).toBe("legal_cancellation_and_refund_policy");
  });

  it("picks the domain Search Console property first", () => {
    const entries = [
      { siteUrl: "https://mananwellness.com/", permissionLevel: "siteRestrictedUser" },
      { siteUrl: "sc-domain:mananwellness.com", permissionLevel: "siteFullUser" },
      { siteUrl: "sc-domain:other.com", permissionLevel: "siteOwner" },
    ];
    expect(pickSite(entries, "https://mananwellness.com")).toBe("sc-domain:mananwellness.com");
    expect(pickSite(entries.slice(0, 1), "https://mananwellness.com")).toBe("https://mananwellness.com/");
    expect(pickSite([{ siteUrl: "sc-domain:mananwellness.com", permissionLevel: "siteUnverifiedUser" }], "https://mananwellness.com")).toBeNull();
  });

  it("parses PageSpeed results", () => {
    const r = parsePageSpeed(
      {
        lighthouseResult: {
          categories: { performance: { score: 0.87 }, seo: { score: 1 }, accessibility: { score: 0.9 }, "best-practices": { score: null } },
          audits: { "largest-contentful-paint": { numericValue: 2800 }, "cumulative-layout-shift": { numericValue: 0.02 } },
        },
        loadingExperience: { overall_category: "FAST", metrics: { CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 5 } } },
      },
      "2026-12-18T00:00:00Z"
    );
    expect(r.performance).toBe(87);
    expect(r.seo).toBe(100);
    expect(r.bestPractices).toBeNull();
    expect(r.lcpMs).toBe(2800);
    expect(r.field?.cls).toBe(0.05);
  });

  it("groups AI referral sources by assistant", () => {
    const report = {
      metricHeaders: [{ name: "sessions" }, { name: "totalUsers" }],
      rows: [
        { dimensionValues: [{ value: "chatgpt.com" }, { value: "current" }], metricValues: [{ value: "5" }, { value: "4" }] },
        { dimensionValues: [{ value: "chat.openai.com" }, { value: "current" }], metricValues: [{ value: "1" }, { value: "1" }] },
        { dimensionValues: [{ value: "perplexity.ai" }, { value: "current" }], metricValues: [{ value: "2" }, { value: "2" }] },
        { dimensionValues: [{ value: "chatgpt.com" }, { value: "previous" }], metricValues: [{ value: "3" }, { value: "3" }] },
      ],
    };
    expect(engineRows(report, "current")).toEqual([
      { key: "ChatGPT", value: 6, users: 5 },
      { key: "Perplexity", value: 2, users: 2 },
    ]);
    expect(engineRows(report, "previous")).toEqual([{ key: "ChatGPT", value: 3, users: 3 }]);
  });
});
