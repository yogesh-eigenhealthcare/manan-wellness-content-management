---
title: Manan Wellness website SEO AEO GEO Plan
description: Plan for improving SEO, AEO & GEO of mananwellness.com
category: General
date: 2026-12-18
tags: [plan, SEO, AEO, GEO]
---

# Manan Wellness — SEO, AEO & GEO Optimisation Plan

**mananwellness.com · Prepared December 2026**

## What this plan covers

- **SEO** (Search Engine Optimisation): ranking on Google for the brand name, for Raipur searches such as "psychiatrist in Raipur", and for condition searches such as "online therapy for anxiety India".
- **AEO** (Answer Engine Optimisation): being the source Google picks for featured snippets, "People also ask" boxes and AI Overviews.
- **GEO** (Generative Engine Optimisation): being named and cited by ChatGPT, Gemini, Perplexity and Claude when people ask about therapy or psychiatrists in Raipur or India.

### Two goals

- Searching **"mananwellness"** should show mananwellness.com first, not Manah Wellness or other similarly named businesses.
- Manan Wellness should rank above platform competitors (Amaha, Apollo 24|7, Practo-style directories) for Raipur mental-health searches, and grow visibility across India.

> Rankings cannot be guaranteed. The brand search usually starts to correct a few weeks after the changes are indexed and the profiles are linked. Local and condition rankings typically take 3 to 6 months of steady work.

---

## 1. Where the site stands today

*Audit of the live site, December 2026, following the claude-seo audit method. Core Web Vitals and Search Console data were not measured; add these once Search Console access is set up.*

### Already in good shape

- Next.js site with server-rendered HTML, canonical tags, robots.txt and an XML sitemap.
- Well-written titles and meta descriptions on every page checked; Open Graph and Twitter cards present.
- Structured data: MedicalOrganization, WebSite, FAQPage, Article, AboutPage, BreadcrumbList and MobileApplication.
- An llms.txt file for AI crawlers, all images with alt text, Hindi and English listed as support languages.

### Problems found

| Priority | Problem | Why it matters |
|---|---|---|
| Critical | No address, city, phone or map anywhere on the site or in the schema. | Google cannot link the website to the Raipur clinic or its Business Profile, so local rankings suffer. |
| Critical | Brand-name confusion: "mananwellness" is treated as a misspelling of Manah Wellness, and a Delhi sound-healing studio uses the same name. | People searching the brand land on other businesses. |
| Critical | Footer credited "© eigenstudio.com" as owner. **Fixed in code (yogesh/main), awaiting deploy.** | Mixed ownership signals weaken the brand entity. |
| Critical | Live site is behind the code: a duplicate page `/blog/doctor-onboarding-guide-copy` is still live. | Thin duplicate pages dilute quality signals. |
| High | No Raipur landing pages. | Competitors rank for "psychiatrist in Raipur" with dedicated city pages. |
| High | No doctor profile pages. | Health sites are judged on who provides the care (E-E-A-T). |
| High | Articles have no named author, medical reviewer or dates. | Weak trust signals for medical content in search and AI answers. |
| High | Homepage H1 rotates "Mental Help Near Me / Therapy Near Me" and never names the brand or city. | Reads as keyword stuffing and misses the brand signal. |
| Medium | Homepage is short (about 680 words); Anxiety Care is not linked from the homepage. | Less context for ranking and for AI answers. |
| Medium | Sitemap has no last-modified dates for the main pages. | Slower recrawling after updates. |

---

## 2. SEO plan

### 2.1 Win the brand search "mananwellness"

- **Done:** added `alternateName: ["Manan", "mananwellness", "mananwellness.com"]` to the Organization and WebSite schema, and corrected the footer copyright to Manan Wellness. Commit and deploy.
- Verify the site in Google Search Console and Bing Webmaster Tools, submit the sitemap and request indexing of the homepage.
- Use exactly "Manan Wellness" with the same address and phone on: Google Business Profile, Instagram, LinkedIn, Play Store listing, Facebook, YouTube, Justdial, Practo, Sulekha and Lybrate. Every profile links to mananwellness.com.
- Add every one of those profile URLs, especially the Google Business Profile, to the `sameAs` list in `src/lib/seo.ts`.
- Put "Manan Wellness" in the homepage H1, e.g. "Manan Wellness: Psychologists & Psychiatrists in Raipur and Online".
- Get links that use the exact name as anchor text: partner hospitals, Raipur news coverage, college counselling cells, doctor bios.

### 2.2 Local SEO for Raipur

- Add a MedicalClinic schema block with the real street address, geo coordinates, phone, opening hours and the Business Profile link.
- Show the address, phone, a map embed and hours on Contact and in the footer, identical to the Business Profile.
- Build `/psychiatrist-in-raipur` and `/psychologist-in-raipur` pages: real doctors, fees, in-clinic vs online options, directions, local FAQs and booking buttons.
- Business Profile: correct primary category (Psychiatrist or Mental health clinic), services list, weekly posts, real photos of the clinic, and a steady flow of genuine patient reviews with replies.

### 2.3 On-page and content

- Create a profile page for each doctor: photo, qualifications, registration number, languages, conditions treated, fees, booking link and Physician or Person schema.
- Add a named author and a clinician reviewer with dates to every article; the code already supports `author` and `reviewer` in `createArticleJsonLd`.
- Expand the homepage with a short "How Manan Wellness works" section, prices, the clinic location and links to all seven care pages, including Anxiety Care.
- Publish two to four new articles a month around real questions: "psychiatrist vs psychologist", "cost of therapy in Raipur", "signs of anxiety in students", Hindi versions of the most-read pages.

### 2.4 Technical

- Redeploy to remove the stale duplicate page; add `lastModified` to the static pages in `sitemap.ts`.
- Measure Core Web Vitals in Search Console and PageSpeed Insights (keep mobile LCP under 2.5 s); consider hosting that allows security headers and longer caching, which GitHub Pages limits.

---

## 3. AEO plan (featured snippets, People also ask, AI Overviews)

Answer engines pick short, direct, well-structured answers from pages they trust. The goal is to make each care page the easiest page to quote.

- Open every care page with a 40 to 60 word plain answer to its main question ("What is depression and when should I see a psychiatrist?") before the longer content.
- Use question-style H2 and H3 headings that match how people search, with the answer in the first sentence below each heading.
- Add FAQPage schema to each care page (it exists on the homepage only) using questions from Google's "People also ask" for that condition.
- Use short numbered steps and comparison tables where people want them: "how to book", "therapy vs medication", "online vs in-person".
- Add HowTo-style content for booking, first-session preparation and medicine ordering through the app.
- Keep facts consistent across pages (fees, languages, hours) so engines do not see contradictions.
- Show medical review: reviewer name, qualification and date near the top of each article.

### Target questions to own

| Question | Page that should answer it |
|---|---|
| Who is the best psychiatrist in Raipur? | `/psychiatrist-in-raipur` |
| How much does therapy cost in Raipur / online in India? | Homepage pricing section + Raipur pages |
| What is the difference between a psychiatrist and a psychologist? | Homepage FAQ (exists) + dedicated article |
| How do I know if I have anxiety or depression? | `/blog/anxiety-care`, `/blog/depression-care` |
| Is online therapy as effective as in-person? | New article |
| Can a psychiatrist prescribe medicine online in India? | New article (reviewed by a psychiatrist) |

---

## 4. GEO plan (ChatGPT, Gemini, Perplexity, Claude)

AI assistants recommend businesses they can find consistently across many trusted sources. They rely on the website, but even more on directories, reviews, news and profiles that agree with each other.

- **Entity consistency:** the same name, description, address, phone, founding facts and doctor list on the website, Business Profile, LinkedIn, Play Store, Justdial, Practo and any press coverage.
- **llms.txt:** already live. Add the Raipur address, doctor list, fees, languages and the booking link once confirmed, and update it whenever these change.
- **AI crawler access:** keep robots.txt open to GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot and Google-Extended unless there is a reason to block them.
- **Citable facts:** publish clear, quotable statements on the About page: what Manan Wellness is, where it is, who the clinicians are, what it costs and how to book.
- **Third-party mentions:** get listed in "best online therapy in India" and "mental health clinics in Raipur" roundups, local news, and Chhattisgarh health directories; these lists are what assistants read.
- **Reviews:** genuine Google and Play Store reviews that mention the service and city.
- **Wikidata:** once there is independent press coverage, create a Wikidata entry for Manan Wellness linking to the website and profiles.
- **Monthly check:** ask ChatGPT, Gemini and Perplexity the target questions in section 3 and record whether Manan Wellness is named and which sources they cite.

---

## 5. 30-day plan

*Only the highest-impact work, in the order it unlocks results. Longer-term items (new articles, press outreach, Wikidata) start after day 30.*

| Days | Task | Where | Owner |
|---|---|---|---|
| 1–2 | Commit and deploy the footer and alternateName changes; confirm the duplicate page is gone | Code | Dev |
| 1–2 | Verify Search Console and Bing Webmaster, submit sitemap, request homepage indexing | Off-site | Dev |
| 1–3 | Collect clinic address, phone, hours, Business Profile URL, doctor details and fees | Business | Clinic |
| 4–7 | Add MedicalClinic schema, address/map/phone on Contact and footer, update sameAs | Code | Dev |
| 4–7 | Rewrite homepage H1 with brand and city; link Anxiety Care from homepage | Code | Dev |
| 4–10 | Make name, address and phone identical on Business Profile, Instagram, LinkedIn, Play Store, Justdial, Practo | Off-site | Marketing |
| 8–14 | Optimise Business Profile: category, services, photos, first weekly post; start asking patients for reviews | Off-site | Clinic |
| 11–20 | Build doctor profile pages and `/psychiatrist-in-raipur` and `/psychologist-in-raipur` | Code + content | Dev + Clinic |
| 15–25 | Add authors, reviewers, dates, a short answer-first intro and FAQ schema to each care page | Code + content | Dev + Doctors |
| 21–25 | Update llms.txt with address, doctors, fees and booking link; deploy and request indexing of new pages | Code | Dev |
| 26–30 | Check results: brand search position, Search Console impressions, Business Profile calls, AI-assistant answers | All | Marketing |

---

## 6. How success is measured

| Metric | Tool | Target |
|---|---|---|
| Position for "mananwellness" and "manan wellness" | Search Console | #1 by day 30, or clearly climbing |
| Position for "psychiatrist in Raipur", "psychologist in Raipur" | Search Console / manual check | Pages indexed and showing impressions by day 30 |
| Business Profile calls, direction requests, website clicks | Business Profile insights | Baseline recorded, rising |
| Organic clicks and booking clicks to app.mananwellness.com | Search Console + GA4 | Baseline recorded, rising |
| Mentions in ChatGPT / Gemini / Perplexity for target questions | Monthly manual test | Baseline recorded on day 30 |
| Number of genuine Google reviews | Business Profile | First new reviews within 30 days |

---

## 7. Information needed before the next code changes

- Clinic street address and geo location
- Public phone number and WhatsApp number
- Opening hours
- Google Business Profile URL
- Doctor names, qualifications, registration numbers and photos (with consent)
- Session fees for online and in-clinic consultations

*None of these will be invented: every value in schema and on the site must match the real Business Profile.*
