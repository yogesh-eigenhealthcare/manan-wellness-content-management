---
title: How the SEO, AEO and GEO scores work in this website
description: What the SEO & AI Search page measures, how each score is calculated, and how to raise it.
category: General
date: 2026-12-18
tags: [guide, SEO, AEO, GEO]
---

# How the SEO, AEO and GEO scores work

The scores on the **SEO & AI Search** page don't come from Google or any AI company; there is no official AEO or GEO score. They come from our own checklist of about 30 checks, run on every page of mananwellness.com during each weekly audit.

- **SEO** (Search Engine Optimisation): can Google find, understand and rank the page?
- **AEO** (Answer Engine Optimisation): can Google snippets, AI Overviews and voice assistants use the page as *the* answer?
- **GEO** (Generative Engine Optimisation): can ChatGPT, Gemini, Perplexity and Claude read, trust and cite the page?
- **Overall** is the average of the three.

> These scores measure whether the site is *ready* to be used by search engines and AI tools. They don't show whether those tools actually cite us. To check that, use the **AI search** tab: it shows visits from AI assistants and gives prompts to paste into ChatGPT, Perplexity and the others.

---

## 1. How the audit reads the site

1. **Pages.** It reads the sitemap and downloads every page as raw HTML, without running JavaScript. That's how most AI crawlers see a site.
2. **What it pulls out of each page:** title, description, headings, paragraphs, structured data (schema), author, dates, links, statistics, and whether "Manan Wellness" is mentioned.
3. **Site-wide files.** It reads `robots.txt`, the sitemap and `llms.txt`, and requests the homepage pretending to be each AI crawler (GPTBot, PerplexityBot, ClaudeBot and others) to check that none of them is blocked.
4. **Speed.** Google PageSpeed Insights measures the main pages on mobile.

The audit runs automatically once a week. A manager can also run it from the **Run audit** button.

---

## 2. How a score is calculated

### Each check gives a result

| Result | Points |
| --- | --- |
| Pass | 100% of its weight |
| Warning | 50% |
| Fail | 0% |
| Not applicable | Left out of the score |

Each check has a **weight** from 1 (minor) to 3 (important).

### Not every check applies to every page

Pages are sorted into types: home, page, article, blog listing, contact and legal. AEO and GEO content checks only apply to the home page, regular pages and articles. Nobody expects the Privacy Policy or the Contact page to answer health questions, so those pages aren't marked down for it.

### From checks to the score on screen

- **Page score** = points earned ÷ maximum points for the checks that apply to that page.
- **Site score** = **70%** the average of all page scores + **30%** the site-wide checks (robots.txt, llms.txt, organisation details). The site-wide share means a single site problem, such as accidentally blocking ChatGPT, still moves the score noticeably.
- **Category bars** (for example "Trust & expertise") use the same method, counting only that category's checks across all pages.

### The to-do list

Every warning and failure becomes a to-do item. Items are ranked by **impact = weight × severity × pages affected**, where a failure counts double. The item at the top is the one that will raise the score the most.

---

## 3. What SEO checks

| Category | What it looks at |
| --- | --- |
| Meta tags | Title and description (present, right length, unique), canonical link, indexable, language, mobile viewport, social sharing tags |
| Page structure | One H1, headings in order, clean URLs |
| Content quality | Enough words, image alt text, no duplicate pages, structured data present |
| Links | No broken links, articles link to other pages on the site |
| Server | Page loads (status 200), few redirects, fast response, HTTPS |
| Speed | PageSpeed performance, Lighthouse SEO and accessibility, LCP, CLS, responsiveness |

---

## 4. What AEO checks

| Category | Check | Weight | Pass rule |
| --- | --- | --- | --- |
| **Structured data** | FAQ markup (home and articles) | 2 | FAQPage schema present; otherwise a warning |
| | Article markup | 2 | Article or MedicalWebPage schema; otherwise a failure |
| | Medical topic markup | 1 | MedicalWebPage or MedicalCondition schema |
| | Breadcrumbs | 1 | BreadcrumbList schema |
| | Organisation details (site-wide) | 2 | Organization schema with name, URL and logo |
| **Answer format** | Question-style headings | 2 | 2 or more headings like "How do I…?" |
| | Short direct answers | 2 | At least half the question headings are followed by a 25–80 word answer |
| | Lists or tables | 1 | At least one list or table |
| | Easy to read | 1 | Flesch reading ease 45+ passes, 25–44 is a warning, under 25 fails |
| **Trust & expertise** | Named author | 2 | A person; an organisation as author is a warning |
| | Medically reviewed | 3 | "Reviewed by Dr…" on the page, or `reviewedBy` in the schema |
| | Published / updated date | 1 | A date is present |

**Why Trust & expertise showed exactly 50% in December 2026:** all three checks were warnings on every article. The author is "Manan Wellness" (an organisation), no reviewer is named, and there is no date. Each check got half points, so the category got 50%.

---

## 5. What GEO checks

| Category | Check | Weight | Pass rule |
| --- | --- | --- | --- |
| **AI crawler access** | AI crawlers allowed in robots.txt (site-wide) | 3 | No AI search crawler is blocked |
| | Not blocked by a firewall (site-wide) | 2 | The homepage loads for each AI crawler |
| | llms.txt (site-wide) | 1 | Present, with a title and links |
| | Readable without JavaScript | 2 | 100+ words in the raw HTML |
| **Brand entity** | Linked official profiles (site-wide) | 2 | 2 or more `sameAs` profile links in the schema |
| | Brand named in the text | 1 | The page text mentions "Manan Wellness" |
| **Citability** | Facts and figures | 2 | 3 or more statistics (%, "1 in 7", lakh, crore…) |
| | Cites trusted sources | 2 | Links to WHO, NIMH, NIMHANS, ICMR, .gov sites or journals; other outbound links are a warning, none is a failure |
| | Opening summary | 1 | The first paragraph is 20–80 words |
| | Recently updated | 1 | Dated within the last 12 months |
| | Sitemap update dates (site-wide) | 1 | 80% or more of sitemap URLs have a `<lastmod>` date |

---

## 6. Worked example: AEO score for `/blog/anxiety-care`

| Check | Weight | Result | Points |
| --- | --- | --- | --- |
| FAQ markup | 2 | Warning | 1 |
| Article markup | 2 | Pass | 2 |
| Medical markup | 1 | Pass | 1 |
| Breadcrumbs | 1 | Pass | 1 |
| Question headings (only 1) | 2 | Warning | 1 |
| Short answers | 2 | Warning | 1 |
| Lists | 1 | Pass | 1 |
| Readability (score 37) | 1 | Warning | 0.5 |
| Author is the organisation | 2 | Warning | 1 |
| No reviewer | 3 | Warning | 1.5 |
| No date | 1 | Warning | 0.5 |
| **Total** | **18** | | **11.5 → 64%** |

The site's AEO score is 70% × the average of all scored pages, plus 30% × the site-wide organisation check.

---

## 7. What raises the scores most

### AEO

- [ ] Add a named clinician as author, a "Medically reviewed by Dr …" line, and published and updated dates to every article. This alone takes Trust & expertise from 50% to 100%.
- [ ] Add FAQ schema and 2 or more question headings to each care page, each followed by a 40–60 word answer.
- [ ] Use shorter sentences and simpler words on pages flagged "Easy to read".

### GEO

- [ ] Add a few statistics to each article, with links to WHO, NIMHANS or similar sources.
- [ ] Mention Manan Wellness by name in the article text.
- [ ] Add `<lastmod>` dates to every URL in the sitemap.

### SEO

- [ ] Work through the speed items in the to-do list, especially responsiveness (Total Blocking Time).

---

## 8. Where to see the details

- **Overview:** the scores, category bars and the ranked to-do list.
- **Pages:** every page with its own SEO, AEO and GEO scores. Open a page to see each check and exactly what was found.
- **Google Search:** clicks, impressions and question-style searches from Search Console. This data is about 3 days behind.
- **AI search:** visits from ChatGPT, Perplexity, Gemini and others, plus copy-paste prompts for checking whether AI tools mention us.
