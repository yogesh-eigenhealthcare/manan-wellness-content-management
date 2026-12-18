import type {
  AiCrawlerAccess,
  CheckStatus,
  PageSpeedResult,
  SeoCategory,
  SeoCheck,
  SeoPillar,
} from "@/types/seo";
import { readingEase, type PageFacts } from "./extract";

/** Builds one check result. */
function check(
  id: string,
  pillar: SeoPillar,
  category: SeoCategory,
  title: string,
  weight: number,
  status: CheckStatus,
  detail: string,
  fix: string
): SeoCheck {
  return { id, pillar, category, title, weight, status, detail, fix };
}

function na(id: string, pillar: SeoPillar, category: SeoCategory, title: string, detail = "Not applicable to this page."): SeoCheck {
  return check(id, pillar, category, title, 1, "na", detail, "");
}

/** Lower-is-better threshold helper. */
function band(value: number, good: number, ok: number): CheckStatus {
  return value <= good ? "pass" : value <= ok ? "warn" : "fail";
}

/** Higher-is-better threshold helper. */
function bandUp(value: number, good: number, ok: number): CheckStatus {
  return value >= good ? "pass" : value >= ok ? "warn" : "fail";
}

function sameUrl(a: string, b: string): boolean {
  const norm = (s: string) => s.replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "").toLowerCase();
  return norm(a) === norm(b);
}

const AUTHORITATIVE_RE =
  /(\.gov(\.[a-z]{2})?$|\.nic\.in$|\.edu$|\.ac\.[a-z]{2}$|(^|\.)who\.int$|nih\.gov$|nimh|nimhans|nhs\.uk$|mohfw|icmr|cdc\.gov$|apa\.org$|psychiatry\.org$|thelancet\.com$|bmj\.com$|nature\.com$|jamanetwork\.com$|sciencedirect\.com$|springer|wiley\.com$|pubmed|cochrane|mayoclinic\.org$|clevelandclinic\.org$|indianjpsychiatry\.org$)/i;

export interface PageCheckInput {
  facts: PageFacts;
  sitemapUrl: string;
  httpStatus: number | null;
  finalUrl: string | null;
  responseMs: number | null;
  duplicateTitleOf: string | null;
  duplicateDescriptionOf: string | null;
  nearDuplicateOf: { path: string; similarity: number } | null;
  brokenLinks: { url: string; status: number | null; internal: boolean }[];
  pagespeed: PageSpeedResult | null;
  brandName: string;
  today: string;
}

/** Pages that are expected to carry real content (not legal / contact / listings). */
function isContentPage(f: PageFacts) {
  return f.pageType === "home" || f.pageType === "article" || f.pageType === "page";
}

export function pageChecks(input: PageCheckInput): SeoCheck[] {
  const { facts: f } = input;
  const out: SeoCheck[] = [];
  const content = isContentPage(f);
  const article = f.pageType === "article";

  // ---------- SEO · meta ----------
  {
    const t = f.title;
    const len = t?.length ?? 0;
    out.push(
      check(
        "meta.title",
        "seo",
        "meta",
        "Page title",
        3,
        !t ? "fail" : len < 30 || len > 65 ? "warn" : "pass",
        t ? `${len} characters: “${t}”` : "No <title> tag.",
        "Write a unique title of 30–60 characters with the main topic first."
      )
    );
    out.push(
      check(
        "meta.title-unique",
        "seo",
        "meta",
        "Unique title",
        2,
        input.duplicateTitleOf ? "fail" : t ? "pass" : "na",
        input.duplicateTitleOf ? `Same title as ${input.duplicateTitleOf}.` : "Title is unique.",
        "Give every page its own title so Google knows which one to rank."
      )
    );
    const d = f.description;
    const dl = d?.length ?? 0;
    out.push(
      check(
        "meta.description",
        "seo",
        "meta",
        "Meta description",
        2,
        !d ? "fail" : dl < 70 || dl > 160 ? "warn" : "pass",
        d ? `${dl} characters.` : "No meta description.",
        "Write a 70–160 character summary that makes people want to click."
      )
    );
    out.push(
      check(
        "meta.description-unique",
        "seo",
        "meta",
        "Unique description",
        1,
        input.duplicateDescriptionOf ? "warn" : d ? "pass" : "na",
        input.duplicateDescriptionOf ? `Same description as ${input.duplicateDescriptionOf}.` : "Description is unique.",
        "Write a different description for each page."
      )
    );
    out.push(
      check(
        "meta.canonical",
        "seo",
        "meta",
        "Canonical link",
        2,
        !f.canonical ? "warn" : sameUrl(f.canonical, input.sitemapUrl) ? "pass" : "warn",
        !f.canonical
          ? "No canonical link."
          : sameUrl(f.canonical, input.sitemapUrl)
            ? "Points to itself."
            : `Points to ${f.canonical}, but the sitemap lists ${input.sitemapUrl}.`,
        "Add <link rel=\"canonical\"> pointing to the page's own preferred URL, and list that same URL in the sitemap."
      )
    );
    const noindex = /noindex/i.test(f.robotsMeta ?? "");
    out.push(
      check(
        "meta.indexable",
        "seo",
        "meta",
        "Allowed in Google",
        3,
        noindex ? "fail" : "pass",
        noindex ? `robots meta is “${f.robotsMeta}”.` : "Page can be indexed.",
        "Remove noindex, or take the page out of the sitemap if it should stay hidden."
      )
    );
    out.push(
      check(
        "meta.lang",
        "seo",
        "meta",
        "Language set",
        1,
        f.lang ? "pass" : "warn",
        f.lang ? `lang="${f.lang}"` : "No lang attribute on <html>.",
        "Add lang=\"en\" (or en-IN) to the <html> tag."
      )
    );
    out.push(
      check(
        "meta.viewport",
        "seo",
        "meta",
        "Mobile viewport",
        1,
        f.hasViewport ? "pass" : "fail",
        f.hasViewport ? "Viewport meta present." : "No viewport meta tag.",
        "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">."
      )
    );
    const missingOg = [
      !f.og.title && "og:title",
      !f.og.description && "og:description",
      !f.og.image && "og:image",
    ].filter(Boolean);
    out.push(
      check(
        "meta.social",
        "seo",
        "meta",
        "Social preview tags",
        1,
        missingOg.length ? "warn" : "pass",
        missingOg.length ? `Missing ${missingOg.join(", ")}.` : "Open Graph title, description and image set.",
        "Add Open Graph tags so links look good on WhatsApp, LinkedIn and Facebook."
      )
    );
  }

  // ---------- SEO · structure ----------
  {
    const n = f.h1.length;
    out.push(
      check(
        "structure.h1",
        "seo",
        "structure",
        "One H1 heading",
        3,
        n === 0 ? "fail" : n > 1 ? "warn" : "pass",
        n === 0 ? "No H1 heading." : n > 1 ? `${n} H1 headings: ${f.h1.slice(0, 3).join(" · ")}` : `“${f.h1[0]}”`,
        "Use exactly one H1 that states what the page is about."
      )
    );
    let skipped: string | null = null;
    let prev = 0;
    for (const h of f.headings) {
      if (prev && h.level > prev + 1) {
        skipped = `H${prev} → H${h.level} at “${h.text.slice(0, 50)}”`;
        break;
      }
      prev = h.level;
    }
    out.push(
      check(
        "structure.heading-order",
        "seo",
        "structure",
        "Heading order",
        1,
        skipped ? "warn" : f.headings.length ? "pass" : "na",
        skipped ? `Skips a level: ${skipped}.` : "Headings go in order.",
        "Don't skip heading levels (H2 then H3, not H2 then H4)."
      )
    );
    const issues: string[] = [];
    if (/[A-Z]/.test(f.path)) issues.push("uppercase letters");
    if (f.path.includes("_")) issues.push("underscores");
    if (f.path.length > 100) issues.push("over 100 characters");
    if (/(^|[-/])copy(\d+)?([-/]|$)/i.test(f.path)) issues.push("“copy” in the address (looks like a duplicate)");
    out.push(
      check(
        "structure.url",
        "seo",
        "structure",
        "Clean URL",
        1,
        issues.length ? "warn" : "pass",
        issues.length ? `URL has ${issues.join(", ")}.` : "Short, lowercase, hyphenated.",
        "Use short lowercase URLs with hyphens; delete or redirect accidental copies."
      )
    );
  }

  // ---------- SEO · quality ----------
  out.push(
    content
      ? check(
          "quality.words",
          "seo",
          "quality",
          "Enough content",
          2,
          f.wordCount < 150 ? "fail" : f.wordCount < 300 ? "warn" : "pass",
          `${f.wordCount} words of main content.`,
          "Aim for 300+ words that fully answer what visitors came for."
        )
      : na("quality.words", "seo", "quality", "Enough content")
  );
  {
    const missing = f.images.filter((i) => i.alt === null).length;
    out.push(
      check(
        "quality.alt",
        "seo",
        "quality",
        "Image alt text",
        2,
        f.images.length === 0 ? "na" : missing === 0 ? "pass" : missing / f.images.length > 0.5 ? "fail" : "warn",
        f.images.length === 0 ? "No images." : `${missing} of ${f.images.length} images have no alt attribute.`,
        "Describe each meaningful image in its alt text (use alt=\"\" for decorative ones)."
      )
    );
  }
  out.push(
    check(
      "quality.duplicate",
      "seo",
      "quality",
      "No duplicate content",
      3,
      input.nearDuplicateOf ? (input.nearDuplicateOf.similarity >= 0.9 ? "fail" : "warn") : "pass",
      input.nearDuplicateOf
        ? `${Math.round(input.nearDuplicateOf.similarity * 100)}% the same as ${input.nearDuplicateOf.path}.`
        : "Content is unique.",
      "Merge or delete the duplicate and redirect it to the original (and remove it from the sitemap)."
    )
  );
  out.push(
    check(
      "quality.structured-data",
      "seo",
      "quality",
      "Structured data",
      2,
      f.jsonLd.errors > 0 ? "fail" : f.jsonLd.types.length ? "pass" : "warn",
      f.jsonLd.errors > 0
        ? `${f.jsonLd.errors} JSON-LD block(s) could not be parsed.`
        : f.jsonLd.types.length
          ? `Types: ${f.jsonLd.types.slice(0, 8).join(", ")}${f.jsonLd.types.length > 8 ? "…" : ""}`
          : "No JSON-LD structured data.",
      "Add valid schema.org JSON-LD (test it with Google's Rich Results Test)."
    )
  );

  // ---------- SEO · links ----------
  {
    const internalBroken = input.brokenLinks.filter((l) => l.internal);
    const externalBroken = input.brokenLinks.filter((l) => !l.internal);
    const list = (ls: typeof input.brokenLinks) =>
      ls
        .slice(0, 3)
        .map((l) => `${l.url.replace(/^https?:\/\//, "")} (${l.status ?? "no response"})`)
        .join(", ");
    out.push(
      check(
        "links.broken",
        "seo",
        "links",
        "No broken links",
        3,
        internalBroken.length ? "fail" : externalBroken.length ? "warn" : "pass",
        internalBroken.length
          ? `${internalBroken.length} broken internal link(s): ${list(internalBroken)}`
          : externalBroken.length
            ? `${externalBroken.length} broken external link(s): ${list(externalBroken)}`
            : "All links work.",
        "Fix or remove links that return errors."
      )
    );
    const contextual = f.links.filter((l) => l.internal && l.inMain && !sameUrl(l.href, f.url)).length;
    out.push(
      article
        ? check(
            "links.internal",
            "seo",
            "links",
            "Links to related pages",
            1,
            contextual >= 2 ? "pass" : "warn",
            `${contextual} internal link(s) inside the article.`,
            "Link to 2+ related articles or service pages from inside the text."
          )
        : na("links.internal", "seo", "links", "Links to related pages")
    );
  }

  // ---------- SEO · server ----------
  out.push(
    check(
      "server.status",
      "seo",
      "server",
      "Page loads (HTTP 200)",
      3,
      input.httpStatus === 200 ? "pass" : "fail",
      input.httpStatus === null ? "No response." : `HTTP ${input.httpStatus}.`,
      "Make sure every sitemap URL returns 200, or remove it from the sitemap."
    )
  );
  {
    const redirected = input.finalUrl && !sameUrl(input.finalUrl, input.sitemapUrl);
    out.push(
      check(
        "server.redirect",
        "seo",
        "server",
        "No redirect",
        1,
        redirected ? "warn" : "pass",
        redirected ? `Redirects to ${input.finalUrl}.` : "Loads directly.",
        "List the final URL in the sitemap and in internal links."
      )
    );
  }
  out.push(
    input.responseMs === null
      ? na("server.response", "seo", "server", "Server response time", "No response.")
      : check(
          "server.response",
          "seo",
          "server",
          "Server response time",
          2,
          band(input.responseMs, 800, 2000),
          `${input.responseMs} ms to download the HTML.`,
          "Use caching / a CDN so the HTML arrives in under 0.8 s."
        )
  );
  out.push(
    check(
      "server.https",
      "seo",
      "server",
      "HTTPS",
      2,
      f.url.startsWith("https://") ? "pass" : "fail",
      f.url.startsWith("https://") ? "Served over HTTPS." : "Not HTTPS.",
      "Serve every page over HTTPS."
    )
  );

  // ---------- SEO · speed (PageSpeed Insights, mobile) ----------
  const ps = input.pagespeed;
  if (!ps) {
    for (const [id, title] of [
      ["speed.performance", "Performance score"],
      ["speed.lighthouse-seo", "Lighthouse SEO score"],
      ["speed.lcp", "Largest Contentful Paint"],
      ["speed.cls", "Layout shift"],
      ["speed.interactivity", "Responsiveness"],
      ["speed.accessibility", "Accessibility score"],
    ] as const) {
      out.push(na(id, "seo", "speed", title, "PageSpeed has not run for this page yet."));
    }
  } else {
    const fix = "Open the page in PageSpeed Insights for the exact fixes.";
    const score = (id: string, title: string, value: number | null, weight: number, good: number, ok: number) =>
      value === null
        ? na(id, "seo", "speed", title, "No score returned.")
        : check(id, "seo", "speed", title, weight, bandUp(value, good, ok), `${value}/100 on mobile.`, fix);
    out.push(score("speed.performance", "Performance score", ps.performance, 2, 90, 50));
    out.push(score("speed.lighthouse-seo", "Lighthouse SEO score", ps.seo, 2, 90, 70));
    const lcp = ps.field?.lcpMs ?? ps.lcpMs;
    out.push(
      lcp === null
        ? na("speed.lcp", "seo", "speed", "Largest Contentful Paint")
        : check(
            "speed.lcp",
            "seo",
            "speed",
            "Largest Contentful Paint",
            2,
            band(lcp, 2500, 4000),
            `${(lcp / 1000).toFixed(1)} s ${ps.field?.lcpMs != null ? "(real users)" : "(lab test)"}; good is ≤ 2.5 s.`,
            "Compress the hero image, preload it, and cut render-blocking scripts."
          )
    );
    const cls = ps.field?.cls ?? ps.cls;
    out.push(
      cls === null
        ? na("speed.cls", "seo", "speed", "Layout shift")
        : check(
            "speed.cls",
            "seo",
            "speed",
            "Layout shift",
            1,
            band(cls, 0.1, 0.25),
            `CLS ${cls.toFixed(2)}; good is ≤ 0.1.`,
            "Give images and embeds fixed width/height so the page doesn't jump."
          )
    );
    const inp = ps.field?.inpMs ?? null;
    out.push(
      inp !== null
        ? check(
            "speed.interactivity",
            "seo",
            "speed",
            "Responsiveness",
            1,
            band(inp, 200, 500),
            `INP ${inp} ms (real users); good is ≤ 200 ms.`,
            "Break up long JavaScript tasks."
          )
        : ps.tbtMs === null
          ? na("speed.interactivity", "seo", "speed", "Responsiveness")
          : check(
              "speed.interactivity",
              "seo",
              "speed",
              "Responsiveness",
              1,
              band(ps.tbtMs, 200, 600),
              `Total blocking time ${Math.round(ps.tbtMs)} ms (lab test); good is ≤ 200 ms.`,
              "Reduce or defer heavy JavaScript."
            )
    );
    out.push(score("speed.accessibility", "Accessibility score", ps.accessibility, 1, 90, 70));
  }

  // ---------- AEO ----------
  const types = new Set(f.jsonLd.types);
  const has = (...t: string[]) => t.some((x) => types.has(x));

  out.push(
    f.pageType === "home" || article
      ? check(
          "aeo.faq-schema",
          "aeo",
          "schema",
          "FAQ structured data",
          2,
          has("FAQPage", "QAPage") ? "pass" : "warn",
          has("FAQPage", "QAPage") ? "FAQPage markup found." : "No FAQPage markup.",
          "Add 3–6 real patient questions with short answers, marked up as FAQPage."
        )
      : na("aeo.faq-schema", "aeo", "schema", "FAQ structured data")
  );
  out.push(
    article
      ? check(
          "aeo.article-schema",
          "aeo",
          "schema",
          "Article structured data",
          2,
          has("Article", "BlogPosting", "MedicalWebPage", "NewsArticle") ? "pass" : "fail",
          has("Article", "BlogPosting", "MedicalWebPage", "NewsArticle")
            ? "Article markup found."
            : "No Article / BlogPosting / MedicalWebPage markup.",
          "Mark the post up as Article or MedicalWebPage with headline, author, dates and image."
        )
      : na("aeo.article-schema", "aeo", "schema", "Article structured data")
  );
  out.push(
    article
      ? check(
          "aeo.medical-schema",
          "aeo",
          "schema",
          "Medical topic markup",
          1,
          has("MedicalWebPage") || has("MedicalCondition") ? "pass" : "warn",
          has("MedicalWebPage")
            ? "MedicalWebPage markup found."
            : has("MedicalCondition")
              ? "MedicalCondition markup found."
              : "No medical schema.",
          "Use MedicalWebPage with “about” → MedicalCondition so engines know the health topic."
        )
      : na("aeo.medical-schema", "aeo", "schema", "Medical topic markup")
  );
  out.push(
    article
      ? check(
          "aeo.breadcrumb",
          "aeo",
          "schema",
          "Breadcrumbs",
          1,
          has("BreadcrumbList") ? "pass" : "warn",
          has("BreadcrumbList") ? "BreadcrumbList found." : "No BreadcrumbList.",
          "Add BreadcrumbList markup (Home › Blog › Article)."
        )
      : na("aeo.breadcrumb", "aeo", "schema", "Breadcrumbs")
  );

  const q = f.questionAnswers.length;
  out.push(
    content
      ? check(
          "aeo.question-headings",
          "aeo",
          "answers",
          "Question-style headings",
          2,
          q >= 2 ? "pass" : "warn",
          q ? `${q} heading(s) phrased as questions, e.g. “${f.questionAnswers[0].question.slice(0, 60)}”.` : "No headings phrased as questions.",
          "Use the questions people actually search as H2s (“How do I know if I have anxiety?”)."
        )
      : na("aeo.question-headings", "aeo", "answers", "Question-style headings")
  );
  {
    const concise = f.questionAnswers.filter((x) => x.answerWords !== null && x.answerWords >= 25 && x.answerWords <= 80).length;
    out.push(
      content && q > 0
        ? check(
            "aeo.concise-answers",
            "aeo",
            "answers",
            "Short direct answers",
            2,
            concise / q >= 0.5 ? "pass" : "warn",
            `${concise} of ${q} question headings are followed by a 25–80 word answer.`,
            "Answer each question in the first 40–60 words right under the heading, then add detail."
          )
        : na("aeo.concise-answers", "aeo", "answers", "Short direct answers", "No question headings to check.")
    );
  }
  out.push(
    article
      ? check(
          "aeo.lists",
          "aeo",
          "answers",
          "Lists or tables",
          1,
          f.hasListOrTable ? "pass" : "warn",
          f.hasListOrTable ? "Has bullet lists or tables." : "No lists or tables.",
          "Use bullet lists for steps/symptoms; engines lift these into answers."
        )
      : na("aeo.lists", "aeo", "answers", "Lists or tables")
  );
  {
    const ease = content ? readingEase(f.proseText) ?? readingEase(f.text) : null;
    out.push(
      ease === null
        ? na("aeo.readability", "aeo", "answers", "Easy to read", "Not enough text to measure.")
        : check(
            "aeo.readability",
            "aeo",
            "answers",
            "Easy to read",
            1,
            bandUp(ease, 45, 25),
            `Reading ease ${ease} (60+ is plain English; 45+ is good for health topics).`,
            "Use shorter sentences and everyday words."
          )
    );
  }
  out.push(
    article
      ? check(
          "aeo.author",
          "aeo",
          "trust",
          "Named author",
          2,
          f.author?.isPerson ? "pass" : f.author ? "warn" : "fail",
          f.author ? `Author: ${f.author.name}${f.author.isPerson ? "" : " (an organisation, not a person)"}.` : "No author.",
          "Credit a named clinician (Person schema with jobTitle and credentials) as the author."
        )
      : na("aeo.author", "aeo", "trust", "Named author")
  );
  out.push(
    article
      ? check(
          "aeo.reviewer",
          "aeo",
          "trust",
          "Medically reviewed",
          3,
          f.hasReviewer ? "pass" : "warn",
          f.hasReviewer ? "Medical reviewer found." : "No “medically reviewed by” or reviewedBy.",
          "Show “Medically reviewed by Dr …, MD Psychiatry” and add reviewedBy to the schema. Health pages need this most."
        )
      : na("aeo.reviewer", "aeo", "trust", "Medically reviewed")
  );
  out.push(
    article
      ? check(
          "aeo.dates",
          "aeo",
          "trust",
          "Published / updated date",
          1,
          f.dateModified || f.datePublished ? "pass" : "warn",
          f.dateModified
            ? `Updated ${f.dateModified.slice(0, 10)}.`
            : f.datePublished
              ? `Published ${f.datePublished.slice(0, 10)}.`
              : "No date.",
          "Show and mark up datePublished and dateModified."
        )
      : na("aeo.dates", "aeo", "trust", "Published / updated date")
  );

  // ---------- GEO · per page ----------
  out.push(
    content
      ? check(
          "geo.server-rendered",
          "geo",
          "access",
          "Readable without JavaScript",
          2,
          f.wordCount >= 100 ? "pass" : "fail",
          `${f.wordCount} words in the raw HTML.`,
          "Render the text on the server; most AI crawlers don't run JavaScript."
        )
      : na("geo.server-rendered", "geo", "access", "Readable without JavaScript")
  );
  out.push(
    article
      ? check(
          "geo.brand-mention",
          "geo",
          "entity",
          "Brand named in text",
          1,
          f.brandMentioned ? "pass" : "warn",
          f.brandMentioned ? `Mentions ${input.brandName}.` : `Doesn't mention ${input.brandName} in the article text.`,
          `Name ${input.brandName} naturally in the text so AI answers tie the advice to us.`
        )
      : na("geo.brand-mention", "geo", "entity", "Brand named in text")
  );
  out.push(
    article
      ? check(
          "geo.stats",
          "geo",
          "citability",
          "Facts and figures",
          2,
          f.statCount >= 3 ? "pass" : "warn",
          `${f.statCount} statistic(s) found.`,
          "Add a few specific numbers (prevalence, timelines, outcomes) with their source."
        )
      : na("geo.stats", "geo", "citability", "Facts and figures")
  );
  {
    const external = f.links.filter((l) => !l.internal);
    const authoritative = external.filter((l) => AUTHORITATIVE_RE.test(new URL(l.href).hostname));
    out.push(
      article
        ? check(
            "geo.citations",
            "geo",
            "citability",
            "Cites trusted sources",
            2,
            authoritative.length ? "pass" : external.length ? "warn" : "fail",
            authoritative.length
              ? `Links to ${authoritative.length} trusted source(s) (e.g. ${new URL(authoritative[0].href).hostname}).`
              : external.length
                ? "Links out, but not to medical or government sources."
                : "No outbound source links.",
            "Cite 1–3 sources such as WHO, NIMH, NIMHANS, ICMR or peer-reviewed journals."
          )
        : na("geo.citations", "geo", "citability", "Cites trusted sources")
    );
  }
  out.push(
    article
      ? check(
          "geo.summary",
          "geo",
          "citability",
          "Opening summary",
          1,
          f.firstParagraphWords !== null && f.firstParagraphWords >= 20 && f.firstParagraphWords <= 80 ? "pass" : "warn",
          f.firstParagraphWords === null ? "No opening paragraph found." : `First paragraph is ${f.firstParagraphWords} words.`,
          "Open with a 2–3 sentence summary that answers the main question on its own."
        )
      : na("geo.summary", "geo", "citability", "Opening summary")
  );
  {
    const date = f.dateModified ?? f.datePublished;
    const ageDays = date ? (Date.parse(input.today) - Date.parse(date)) / 86_400_000 : null;
    out.push(
      article
        ? check(
            "geo.freshness",
            "geo",
            "citability",
            "Recently updated",
            1,
            ageDays === null ? "warn" : ageDays <= 365 ? "pass" : "warn",
            ageDays === null ? "No date, so freshness is unknown." : `Last dated ${Math.round(ageDays)} days ago.`,
            "Review health articles at least yearly and update dateModified."
          )
        : na("geo.freshness", "geo", "citability", "Recently updated")
    );
  }

  return out;
}

export interface SiteCheckInput {
  siteUrl: string;
  robotsFound: boolean;
  robotsListsSitemap: boolean;
  sitemapFound: boolean;
  sitemapUrlCount: number;
  sitemapWithLastmod: number;
  httpsRedirects: boolean | null;
  aiCrawlers: AiCrawlerAccess[];
  llms: { found: boolean; bytes: number; links: number; hasHeading: boolean };
  home: PageFacts | null;
}

export function siteChecks(s: SiteCheckInput): SeoCheck[] {
  const out: SeoCheck[] = [];

  out.push(
    check(
      "site.robots",
      "seo",
      "server",
      "robots.txt",
      2,
      s.robotsFound ? (s.robotsListsSitemap ? "pass" : "warn") : "fail",
      s.robotsFound ? (s.robotsListsSitemap ? "Found, and it points to the sitemap." : "Found, but it doesn't list the sitemap.") : "No robots.txt.",
      "Serve /robots.txt with a Sitemap: line."
    )
  );
  out.push(
    check(
      "site.sitemap",
      "seo",
      "meta",
      "XML sitemap",
      3,
      s.sitemapFound && s.sitemapUrlCount > 0 ? "pass" : "fail",
      s.sitemapFound ? `${s.sitemapUrlCount} URLs.` : "No sitemap.xml found.",
      "Publish /sitemap.xml with every page you want indexed and submit it in Search Console."
    )
  );
  out.push(
    s.httpsRedirects === null
      ? na("site.https-redirect", "seo", "server", "HTTP → HTTPS redirect", "Could not test.")
      : check(
          "site.https-redirect",
          "seo",
          "server",
          "HTTP → HTTPS redirect",
          2,
          s.httpsRedirects ? "pass" : "fail",
          s.httpsRedirects ? "http:// redirects to https://." : "http:// does not redirect to https://.",
          "Permanently redirect http:// to https://."
        )
  );

  // AEO: organisation + homepage FAQ.
  const homeNodes = s.home?.jsonLd.nodes ?? [];
  const org = homeNodes.find((n) => {
    const t = n["@type"];
    const list = Array.isArray(t) ? t : [t];
    return list.some((x) => typeof x === "string" && /Organization$|MedicalBusiness|MedicalClinic/.test(x));
  });
  {
    const missing = org ? ["name", "url", "logo"].filter((k) => !org[k]) : ["name", "url", "logo"];
    out.push(
      check(
        "site.org-schema",
        "aeo",
        "schema",
        "Organisation details",
        2,
        !org ? "fail" : missing.length ? "warn" : "pass",
        !org ? "No Organization schema on the homepage." : missing.length ? `Organization schema is missing ${missing.join(", ")}.` : `${String(org["@type"])} with name, url and logo.`,
        "Describe the organisation on the homepage (MedicalOrganization with name, url, logo, contact)."
      )
    );
  }
  {
    const sameAs = org ? (Array.isArray(org.sameAs) ? org.sameAs : org.sameAs ? [org.sameAs] : []) : [];
    out.push(
      check(
        "geo.org-sameas",
        "geo",
        "entity",
        "Linked official profiles",
        2,
        sameAs.length >= 2 ? "pass" : sameAs.length === 1 ? "warn" : "fail",
        sameAs.length ? `${sameAs.length} profile link(s) in sameAs.` : "No sameAs links in the Organization schema.",
        "List official profiles (Instagram, LinkedIn, Facebook, YouTube, Play Store) in the Organization's sameAs so AI tools recognise the brand."
      )
    );
  }

  // GEO: AI crawler access.
  {
    const blockedSearch = s.aiCrawlers.filter((b) => b.purpose === "search" && !b.allowedByRobots);
    const blockedTraining = s.aiCrawlers.filter((b) => b.purpose === "training" && !b.allowedByRobots);
    out.push(
      check(
        "geo.ai-crawlers",
        "geo",
        "access",
        "AI crawlers allowed in robots.txt",
        3,
        blockedSearch.length ? "fail" : blockedTraining.length ? "warn" : "pass",
        blockedSearch.length
          ? `Blocks AI search crawlers: ${blockedSearch.map((b) => b.bot).join(", ")}.`
          : blockedTraining.length
            ? `Blocks AI training crawlers: ${blockedTraining.map((b) => b.bot).join(", ")}.`
            : `All ${s.aiCrawlers.length} AI crawlers checked are allowed.`,
        "Allow OAI-SearchBot, PerplexityBot, Claude-SearchBot and similar in robots.txt so AI search can cite you."
      )
    );
    const tested = s.aiCrawlers.filter((b) => b.httpStatus !== null);
    const firewall = s.aiCrawlers.filter((b) => b.httpStatus !== null && b.httpStatus !== 200);
    out.push(
      tested.length === 0
        ? na("geo.ai-fetch", "geo", "access", "AI crawlers not blocked by firewall")
        : check(
            "geo.ai-fetch",
            "geo",
            "access",
            "AI crawlers not blocked by firewall",
            2,
            firewall.length ? "fail" : "pass",
            firewall.length
              ? `Homepage returned ${firewall.map((b) => `${b.httpStatus} to ${b.bot}`).join(", ")}.`
              : "Homepage loads for AI crawler user agents.",
            "Check CDN / firewall bot rules (e.g. Cloudflare “Block AI bots”) so AI crawlers aren't blocked."
          )
    );
  }
  out.push(
    check(
      "geo.llms-txt",
      "geo",
      "access",
      "llms.txt",
      1,
      !s.llms.found ? "warn" : s.llms.hasHeading && s.llms.links > 0 ? "pass" : "warn",
      !s.llms.found
        ? "No /llms.txt."
        : `Found (${s.llms.bytes.toLocaleString("en-IN")} bytes, ${s.llms.links} link(s)${s.llms.hasHeading ? "" : ", no # title"}).`,
      "Publish /llms.txt: a # title, a one-paragraph summary, and links to your key pages."
    )
  );
  {
    const share = s.sitemapUrlCount ? s.sitemapWithLastmod / s.sitemapUrlCount : 0;
    out.push(
      s.sitemapFound
        ? check(
            "geo.sitemap-lastmod",
            "geo",
            "citability",
            "Sitemap shows update dates",
            1,
            share >= 0.8 ? "pass" : "warn",
            `${s.sitemapWithLastmod} of ${s.sitemapUrlCount} URLs have <lastmod>.`,
            "Add an accurate <lastmod> to every sitemap URL so crawlers re-read updated pages."
          )
        : na("geo.sitemap-lastmod", "geo", "citability", "Sitemap shows update dates")
    );
  }
  return out;
}
