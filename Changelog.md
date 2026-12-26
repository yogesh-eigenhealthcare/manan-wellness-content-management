# Changelog

All notable changes and features implemented in the Manan Wellness Content Studio project.

---

## [2026-12-26] - PDFs on the Docs Page

- `/docs` now lists PDF files from `src/contents` next to the markdown docs, with a PDF badge. Opening one shows it in the browser's PDF viewer, with **Open in new tab** and **Download** buttons (`src/components/docs/PdfViewer.tsx`).
- PDFs stay team-only: `/api/docs/<file>.pdf?file=1` needs a signed-in team member, like the rest of the Docs API.
- The title comes from the file name. An optional `<file>.pdf.md` with frontmatter sets the title, description, category, date, tags or draft.
- Markdown docs can link to a PDF with a relative path, such as `[Guide](guide.pdf)`.

---

## [2026-12-23] - Three Roles, Invite-Only Access, New Workflow Labels & Script Uploads

### 👥 Three roles: Admin, Creator and Approver

- Replaced the two roles (Manager and Member) with three (`UserRole` in `src/types/content.ts`, with `ROLE_LABELS`):

  | Role | Can do |
  | --- | --- |
  | **Admin** | Everything, including managing roles, connected accounts and analytics syncs, and deleting items. |
  | **Creator** | Submit ideas, edit references and scripts, upload drafts, mark items posted, read comments. |
  | **Approver** | Comment, approve or park ideas, approve drafts or request changes. Approvers see the brief read-only. |

- Existing accounts keep working: `normalizeRole` treats a stored `manager` as Admin and `member` as Creator, in the app, the server and `firestore.rules`.
- `AuthContext` now exposes `role`, `isAdmin`, `canCreate`, `canReview` and `teamUsers` instead of `isManager`. Buttons and forms across the Dashboard, Content, Board, Posting Calendar, item page and Settings are shown only to roles allowed to use them (for example, **Submit idea** only for Creators and Admins).
- Server routes now call `requireAdmin` (renamed from `requireManager`). This covers social accounts, analytics and SEO sync and status, and the YouTube channel route. `requireMember` accepts all three roles plus the old ones.
- Workflow transitions are defined per role in `src/lib/workflow.ts` (`CREATOR_TRANSITIONS`, `APPROVER_TRANSITIONS`, `ADMIN_TRANSITIONS`). Approvers can change only approval fields; only Admins can change the assignees or effort level while approving.
- **Team roles** modal and `scripts/seed-managers.mjs`: role choices are Admin, Creator and Approver. The seed script now creates Admins (`teamTag: "Admin"`), and `scripts/managers.json` was updated to match.
- **Suggested assignees** are now the signed-in users with the Approver role (`approverNames`). The hard-coded team list (`TEAM_ASSIGNEE_OPTIONS`) is gone. The assignee filters on `/content` and `/board` list the Approvers plus any name already saved on an item (`assigneeFilterOptions`).
- Comments show the author's role (Admin, Creator or Approver).

### 🔄 Workflow labels and the new "Changes done" stage

- Renamed stages across the board, content table, dashboard, progress bar and item page:
  - **Idea pending approval** → **Idea**
  - **Approved to recreate / Approved and in production** → **Approved idea**
  - **Final video review / Final review** → **Content for review**
  - **Approved to post** → **Ready to post**
- New **Changes done** status (`changes_done`): a revised draft submitted after **Changes requested** goes here instead of back to Content for review, so reviewers can tell a re-submission from a first draft (`draftSubmitStatus`). Approvers and Admins can approve it or request more changes.
- Added a **Changes done** column on `/board`, a stage filter on `/content` and a dashboard count. The progress bar shows "Changes done" at the review step.
- Status descriptions no longer mention "Marketing Manager"; they now say "approver" or "approval".

### 💡 Idea submission form

- New **Upload platform** picker (Instagram, YouTube, LinkedIn; more than one allowed). It uses the new `PlatformPicker` component and saves `platforms` on the item. It can also be edited on the item page, and shows in the brief.
- New **Script** field with a choice:
  - **Write script**: saved as the inline script (`scriptText`).
  - **Upload script**: a PDF, Word (`.doc`, `.docx`) or `.txt` file up to 650 KB (`prepareScriptFile` in `src/lib/fileUpload.ts`).
- Removed the backup link, adaptation idea, Google Doc script URL and editing notes fields from the form, to keep it short. They can still be filled in on the item page.
- The idea and its script file are saved together in one Firestore batch.

### 📄 Script files on the item page

- The **Script file** row on the item page lets Creators and Admins upload or replace the script file and anyone download it.
- The file is stored in the `contentItems/{id}/scripts/current` subcollection, and only its name (`scriptFileName`) is kept on the item. Lists and boards don't download file contents; the file is fetched only when someone clicks download (`getScriptFileUrl`).

### 🔐 Invite-only access

- Only people an Admin has added by email can use the studio. Signing in with an email that hasn't been added deletes that new login and shows *"This email has not been added to the team. Ask an admin to add it, then try again."*
- Email-and-password accounts must verify their email first. A verification link is sent automatically. Google sign-in works straight away.
- The dashboard only appears once the team profile is confirmed (`admitUser` in `AuthContext.tsx`). If an Admin removes someone, they're signed out with *"Your access was removed."*
- **Settings → Team roles and permissions**:
  - **Add a user by email** with a role.
  - Change a member's role with **Save**.
  - **Remove** a member, which deletes their profile and invite (`removeMember`). Admins can't remove themselves.
  - **Show more / Show less** for long lists.
- The login screen now says "Invited team members only", and the sign-up link reads "Added by an admin? Create your password".

### 🧩 Item page refactor (`ContentDetailView.tsx`)

- Approvers see a read-only **Reference details and brief** summary instead of a disabled form. It shows only filled-in fields: title, format, topic, effort, target date, upload platforms, assigned team, reference links, adaptation idea, editing notes and call to action.
- "Created by" and "Last updated by" details were moved into a shared block used in both the edit form and the read-only view.

### 🔒 Firestore rules and tests

- Rules check each role: Admins can do everything; Creators can create and edit content, drafts and script files; Approvers can only comment and approve. A new `scripts` subcollection is checked by `isValidScriptFile`.
- Invite-only:
  - A `users` profile can be created only for a verified email with an invite in `rolePreassignments`.
  - Every other collection requires a team profile (`hasUserDoc()` instead of just being signed in).
  - Admins can delete other members' profiles.
- New rules tests:
  - approvers limited to comments and review, and creators to content;
  - an item with every field filled stays within rule limits;
  - only verified, invited emails are admitted, and admins can remove members.
- Updated the `src/lib/workflow.test.ts` tests for the new role transitions and the Changes done stage.
- These rules must be deployed with the app: `npx firebase-tools deploy --only firestore:rules`.

### 📝 Docs

- `README.md` now covers the three roles, invite-only access and how to add the first Admin. Mentions of "manager" in setup steps now say "admin".
- Updated the title of `How_SEO_AEO_GEO_Scores_Work.md`.

---

## [2026-12-18] - Docs, SEO & AI Search

### 📚 Docs page (`/docs`)

- Added a **Docs** page and sidebar entry, directly below **Pipeline Insights**. Renamed **Website & App Analytics** to **Web & App Analytics**.
- Docs are markdown files in `src/contents/` (sub-folders allowed). Frontmatter is parsed with `gray-matter`: `title`, `description`, `category`, `date`, `tags` and `draft`. Without a title, the first `#` heading or the file name is used. Files and folders starting with `_` or `.` are ignored.
- Library view with grid and list layouts, search, a category filter and sorting (newest first by default, oldest first, or by title). Opening a doc shows an **On this page** table of contents from its headings, highlighting the current section. The reader renders GitHub-flavoured markdown (tables, task lists, code blocks) with `react-markdown` + `remark-gfm`. Raw HTML is shown as text, not executed. Links to other `.md` files open the matching doc.
- New team-only routes `/api/docs` and `/api/docs/[...slug]`, protected by a new `requireMember` check (any signed-in manager or member). Slugs are validated so nothing outside `src/contents` can be read.
- `next.config.ts` bundles `src/contents/**` with those routes (`outputFileTracingIncludes`) so the files are available on Vercel.
- Added `gray-matter`, `react-markdown` and `remark-gfm` as dependencies, a sample `src/contents/welcome.md`, and tests in `src/lib/server/docs.test.ts`.

### 📝 New docs

- `Manan_Wellness_SEO_AEO_GEO_Plan.md`: SEO, AEO and GEO optimisation plan for mananwellness.com (renamed from `Manan Wellness SEO AEO GEO Plan.md` so the file name has no spaces).
- `How_SEO_AEO_GEO_Scores_Work.md`: guide to the SEO & AI Search page. Covers how the audit reads the site, how check results and weights become page, site and category scores, every AEO and GEO check with its pass rule, a worked example, and the changes that raise the scores most.

### 🔎 SEO & AI Search page (`/seo`)

- Added an **SEO & AI Search** page and sidebar entry, directly below **Web & App Analytics**. It monitors mananwellness.com only; app.mananwellness.com isn't audited yet.
- Four scores shown as rings, with change since the previous audit:
  - **SEO**: can Google find, understand and rank the page?
  - **AEO** (Answer Engine Optimisation): can snippets, AI Overviews and voice assistants use the page as the answer?
  - **GEO** (Generative Engine Optimisation): can ChatGPT, Gemini, Perplexity and Claude read, trust and cite the page?
  - **Overall**: the average of the three.
- Four tabs:
  - **Overview**: the scores, a bar for each category, pass/warning/fail counts, and a to-do list ranked by impact (weight × severity × pages affected; failures count double).
  - **Pages**: every crawled page with its own SEO, AEO and GEO scores and its PageSpeed results. Opening a page lists each check with what was found and how to fix it, plus a link to inspect the URL in Search Console.
  - **Google Search**: Search Console clicks, impressions, CTR and average position for 7, 30 or 90 days, with a daily trend, change against the previous period, top queries, top pages, question-style queries ("how", "what", "why"…) and a device split.
  - **AI search**: visits from AI assistants (ChatGPT, Perplexity, Gemini, Copilot, Claude and others, from GA4) by engine and landing page, a table of which AI crawlers are allowed in `robots.txt` and which actually get through, and the `llms.txt` status.
- **AI visibility prompts** (no paid AI APIs): 17 ready-made prompts in three groups (discovery, brand, topics), each with a note on what to look for in the answer. Each prompt can be copied, or opened directly in ChatGPT, Perplexity or Google AI Mode. Gemini, Claude and Copilot are copy-and-paste only.
- Managers get **Run audit** and **Refresh search data** buttons, and a setup notice listing any missing server settings.

### 🧪 Site audit (`src/lib/server/seo/`)

- `audit.ts`: reads `robots.txt`, the sitemap (including sitemap indexes) and `llms.txt`, and tests the http → https redirect. Crawls up to 60 sitemap pages as raw HTML (no JavaScript, as most AI crawlers see them), 5 at a time. Requests the homepage with each AI crawler's user agent to catch firewall blocks. Checks up to 150 links (internal links fail on an error or no response; external links only on 404/410) and flags near-duplicate pages.
- `extract.ts`: pulls page facts with `node-html-parser`: title, description, canonical, robots meta, headings, word count, image alt text, links, JSON-LD types (including `@graph`), author, reviewer, dates, question headings and the length of the answer below each, lists and tables, statistics (including Indian formats such as 1,20,000, lakh and crore), trusted-source citations, brand mentions and the opening paragraph. Readability (Flesch reading ease) is measured on paragraph and list text only, so headings and navigation don't skew it.
- Pages are classified as home, page, article, listing, contact or legal. AEO and GEO content checks only apply to home, regular pages and articles.
- `checks.ts`: about 30 page checks and 9 site-wide checks, each with a weight from 1 to 3:
  - **SEO**: meta tags (title, description, uniqueness, canonical, indexable, language, viewport, social tags), structure (one H1, heading order, clean URLs), content quality (word count, alt text, duplicates, structured data), links (broken, internal), server (status, redirects, response time, HTTPS), speed (performance, Lighthouse SEO and accessibility, LCP, CLS, responsiveness), plus `robots.txt`, sitemap and https-redirect site checks.
  - **AEO**: structured data (FAQ, Article, medical topic, breadcrumbs, organisation), answer format (question headings, 25–80 word answers, lists or tables, readability) and trust (named author, medical reviewer, dates).
  - **GEO**: AI crawler access (`robots.txt` rules, live fetch as each bot, `llms.txt`, readable without JavaScript), brand entity (`sameAs` profile links, brand named in the text) and citability (statistics, trusted sources such as WHO, NIMHANS and ICMR, opening summary, freshness within 12 months, sitemap `<lastmod>` coverage).
- `robots.ts`: `robots.txt` parser following RFC 9309 (groups, longest match, `*` and `$`) and a list of 11 AI crawlers: OAI-SearchBot, ChatGPT-User, GPTBot, PerplexityBot, Perplexity-User, Claude-SearchBot, Claude-User, ClaudeBot, Google-Extended, Applebot-Extended and Bingbot, each marked as search or training.
- `score.ts`: pass = 1, warning = 0.5, fail = 0, not applicable is excluded. Page score = weighted percentage. Site score = 70% the average of page scores + 30% site-wide checks. Category scores use the same weighting across all pages.
- `pagespeed.ts`: Google PageSpeed Insights API v5 (mobile): performance, SEO, accessibility and best-practices scores, lab LCP, CLS and Total Blocking Time, and real-user (CrUX) field data when available. Runs 4 pages at a time within the time budget and reuses results under 45 days old when a run is cut short.

### 🔌 Data sources and sync

- `searchConsole.ts`: Search Console API with the existing analytics service account (added the `webmasters.readonly` scope in `google.ts`). Prefers the `sc-domain:` property and stores daily totals and range summaries. Data is about 3 days behind, so syncs end 3 days ago.
- `aiReferrals.ts`: GA4 Data API report of sessions whose source matches a known AI assistant, compared with the previous period, using the website GA4 property.
- `sync.ts`: `syncSeo` writes `seoSearchDaily/{date}`, `seoSearch/{range}`, `seoPages/{id}` (removing pages no longer in the sitemap), `seoAudits/{date}` and `seoStatus/website`. The first search sync loads 180 days; later ones re-read 10 days. Failures are saved as errors on the status document without blocking the other part.
- New routes:
  - `/api/seo/sync`: Vercel Cron daily at 02:30 UTC. Search data syncs every day; the audit runs when the last one is more than 6.5 days old. Managers can also call it with `{ part: "audit" | "search" | "all" }`. Runs for up to 300 seconds.
  - `/api/seo/status`: manager-only setup status and the service account email.
- New environment variables in `.env.local.example`: `PAGESPEED_API_KEY` (Google Cloud API key restricted to the PageSpeed Insights API), and optional `SEO_SITE_URL` (default `https://mananwellness.com`) and `SEARCH_CONSOLE_SITE`. Uses the existing `GA4_WEBSITE_PROPERTY_ID` for AI visits.
- Client: `useSeo` hook (live Firestore listeners for status, the last 26 audits, pages, search ranges and daily search data) and `src/lib/seo/api.ts` for the manager buttons.

### ♻️ Shared components

- Moved `BarList` from `WebAnalyticsView.tsx` to `src/components/ui/BarList.tsx` so the SEO page can reuse it.

### 🔒 Firestore rules and tests

- `seoStatus`, `seoAudits`, `seoPages`, `seoSearch` and `seoSearchDaily` are read-only for signed-in users and written only by the server.
- Added rules tests, and 19 unit tests in `src/lib/server/seo/seo.test.ts` covering `robots.txt` parsing, page extraction, checks, scoring, sitemap parsing, page IDs, Search Console property selection, PageSpeed parsing and AI engine grouping.
- Added `node-html-parser` as a dependency.

---

## [2026-12-17] - Website & App Analytics

### 🌐 Website & App Analytics page (`/web-analytics`)

- Added a **Website & App Analytics** page and sidebar entry, directly below **Social Media Insights**. Renamed the pipeline **Insights** nav item to **Pipeline Insights**.
- Three tabs with a 7, 30 or 90 day range picker, period-over-period change and a manager **Refresh now** button:
  - **mananwellness.com** (GA4 `G-EYJWSJ1GBT`, Clarity `yuh1lyn7g8`): users, new users, sessions, page views, engagement rate, average engagement time, daily trend, top pages, traffic channels, countries, devices and top events.
  - **Manan Wellness (web app)** (GA4 `G-Z0ZDT0JX5M`, shared with the Android app; Clarity `yuh04t5jms`): the same metrics plus a daily users split by platform (Web, Android, iOS).
  - **Play Store** (`com.mananwellness.com`): installed audience, installs, uninstalls, rating, store listing visitors and conversion, store traffic sources, crash and ANR rates, and latest reviews with reply status.
- Microsoft Clarity behaviour panel on both web tabs: sessions, scroll depth, active time per session, and share of sessions with rage clicks, dead clicks, quick backs and script errors.

### 🔌 Data sources and daily sync

- New server routes: `/api/analytics/sync` (Vercel Cron daily at 02:00 UTC plus manager refresh, optional `{ source }`) and `/api/analytics/status` (manager-only setup status and service account email).
- Adapters in `src/lib/server/analytics/`:
  - `ga4.ts`: Google Analytics Data API. Daily totals, per-platform split, top lists and exact current vs previous range totals, because unique users can't be summed across days.
  - `clarity.ts`: Clarity Data Export API (last 24 hours, rate-limited to one call per source every 2 hours). Daily snapshots are kept so trends build up over time.
  - `playStore.ts`: Play Console bulk reports from Cloud Storage (installs, ratings, store performance by traffic source), Play Developer Reporting API (crash and ANR rates) and Android Publisher API (reviews, kept because the API only returns 7 days).
  - `csv.ts`: decoder and parser for UTF-16LE Play report CSVs.
- Authentication uses a Google service account (`ANALYTICS_SERVICE_ACCOUNT_KEY`, falling back to `FIREBASE_SERVICE_ACCOUNT_KEY` or Application Default Credentials). Added `google-auth-library` as a direct dependency.
- First sync loads 180 days of history. Later syncs re-read 10 days (GA4) or 40 days (Play) to pick up late revisions. Partial failures are stored as warnings without blocking the other parts.
- New environment variables in `.env.local.example`: `GA4_WEBSITE_PROPERTY_ID`, `GA4_APP_PROPERTY_ID`, `CLARITY_WEBSITE_API_TOKEN`, `CLARITY_APP_API_TOKEN`, `PLAY_PACKAGE_NAME`, `PLAY_REPORTS_BUCKET`.

### ⚙️ Settings

- **Settings → Website & app analytics**: per-source sync status, last error and warnings, missing server settings, setup instructions, a copyable service account email to grant access to, and **Sync now**.

### ♻️ Shared components

- Extracted a generic `TrendChart` (`src/components/charts/`). `SocialTrendChart` is now a thin wrapper around it.
- Moved `KpiCard` to `src/components/ui/KpiCard.tsx` with an `invert` option for metrics where lower is better. A 0% change now shows in a neutral colour.

### 🔒 Firestore rules and tests

- `analyticsSources`, `analyticsDaily`, `analyticsBreakdowns` and `playReviews` are read-only for signed-in users and written only by the server.
- Added rules tests and unit tests for GA4, Clarity, Play CSV, vitals and review parsing, and analytics summaries.
- Ignored `public/past_analytics/` so manual Play Console exports aren't committed or publicly served.

---

## [2026-12-15] - Social Media Insights

### 📊 Social Media Insights page (`/social-insights`)

- Added a new **Social Media Insights** page and sidebar entry, separate from the existing pipeline **Insights** page.
- Platform tabs (All, YouTube, Instagram, Facebook, LinkedIn), range picker (7, 30 or 90 days, 12 months), KPI cards with period-over-period change, views-per-day and follower trend charts, per-platform comparison, top posts table, and performance by studio topic and format.
- Posted studio items now show their live **Post performance** on the item page when the published link matches a synced post.

### 🔌 Connected accounts and daily sync

- **Settings → Connected social accounts**: managers can connect, reconnect, sync and disconnect YouTube, Instagram, Facebook Pages and LinkedIn Pages through OAuth.
- New server routes: `/api/social/connect/[platform]`, `/api/social/callback/[platform]`, `/api/social/sync` (Vercel Cron daily plus manager refresh), `/api/social/accounts/[platform]` (disconnect) and `/api/social/status`.
- Platform adapters in `src/lib/server/social/` map each API into one shared daily and post shape. Tokens are encrypted with AES-256-GCM in the server-only `socialTokens` collection.
- `firebase-admin` moved to runtime dependencies. Added `vercel.json` with the cron schedule.

### ▶️ YouTube by channel ID (no channel sign-in)

- Managers can add YouTube by channel ID, @handle or channel link (`/api/social/youtube-channel`) using a server `YOUTUBE_API_KEY`, for organisations that can't grant OAuth access to the channel.
- Reads public channel and video stats. Daily views and subscriber change come from day-over-day lifetime snapshots (`lifetimeViews`, `snapshotSubscribers`, `derived` on `socialDaily`).

### 🔒 Firestore rules and tests

- `socialAccounts`, `socialDaily` and `socialPosts` are read-only for signed-in users. `socialTokens` and `socialOAuthStates` are denied to all clients.
- Added rules tests and unit tests for post-link matching, insight aggregation and token encryption.

---

## [2026-12-07] - Light Blue Theme, Top-Right Profile Avatar, Priority Reviews, Submission Dates, Sorting & Animated Board Grid

### 🎨 Theme Palette, Dark Mode Variant & Card Contrast

- **Light Mode Blue Palette**:
  - Updated `src/app/globals.css` with the new light-mode blue palette (`#E8F5FE` canvas, `#DDF0FE` raised surfaces, `#B8E0FD` active/borders, `#1A9CF9` primary accent, and `#093757` / `#0C4670` / `#1475BB` ink tokens).
  - Updated `StudioLogo.tsx` light-mode badge styling to match the blue palette.
- **Restored Dark Mode & Scoped `dark:` Variant**:
  - Restored the previous dark-mode palette (`#101114`, `#151619`, `#181a1f`, `#22252b`, `#f2d9dc` / `#f3c68f` accents) while keeping the light blue palette.
  - Added `@custom-variant dark (&:where(.dark, .dark *));` in `src/app/globals.css` so Tailwind `dark:` utilities follow the in-app theme instead of overriding light mode when the OS is set to dark mode.
- **Clear Card Separation**:
  - Updated KPI cards and section cards on `DashboardView.tsx` and `InsightsView.tsx` to use crisp `studio-surface` backgrounds with `border-[var(--border-strong)]` and `shadow-xs`.
  - Updated `/board` column trays (`#D0E8FC` light / `#15181E` dark) and cards (`#FFFFFF` light / `#22252D` dark) for clear visual contrast.

---

### 👤 Top-Right Profile Avatar & Simplified Review Labels

- **Header Profile Avatar Menu**:
  - Replaced the top-right `+ Create` button in `AppShell.tsx` with a circular user profile avatar (showing `photoURL` with initials fallback).
  - Clicking the avatar opens a dropdown displaying the user's name, email, role badge (`Manager` / `Team member`), `Settings` link, and `Sign out` action; removed the duplicate profile footer from the sidebar.
- **Removed "Gate 1" & "Gate 2" Terminology**:
  - Replaced user-facing `Gate 1` and `Gate 2` labels with **Idea pending** / **Idea approval** and **Final review** across `workflow.ts`, `PipelineBoard.tsx`, `DashboardView.tsx`, `InsightsView.tsx`, `ContentDetailView.tsx`, `SubmitIdeaModal.tsx`, `TeamRolesModal.tsx`, and `SettingsView.tsx`.

---

### 📅 Submission Dates, Backfill & Sorting (`/content` and `/board`)

- **Idea Submission Date Tracking**:
  - Added optional `submittedDate` (`YYYY-MM-DD`) to `ContentItem` (`src/types/content.ts`) and updated `submitIdea` (`src/hooks/useContentItems.ts`) to record the submission date automatically.
  - Backfilled `submittedDate` across all 100 existing Cloud Firestore `contentItems` with dates across **October & November 2026**.
  - Displayed the submitted date in the `/content` table (`Submitted` column), on `/board` cards, and in `ContentDetailView.tsx`.
- **Sorting & Aligned Filters**:
  - Added `src/lib/date.ts` (`formatSubmittedDate`, `sortContentItems`) with unit tests in `src/lib/date.test.ts`.
  - Added sorting controls to both `/content` (`ContentView.tsx`) and `/board` (`src/app/board/page.tsx`) supporting `Oldest submitted` (default), `Newest submitted`, `Item # (High to low)`, `Item # (Low to high)`, and `Title A–Z`.
  - Aligned `/content` stage filter pills in `ContentView.tsx` to match the exact `/board` workflow categories (`All stages`, `Idea pending`, `Approved and in production`, `Final review`, `Changes requested`, `Ready to post`, `Posted`, `Parked`).

---

### 📌 Priority for Review & Board UX Enhancements

- **Priority Review Queue**:
  - Added optional `isPriority` flag to `ContentItem`, `firestore.rules` (deployed to Cloud Firestore), and a **"Mark as priority for review"** checkbox in `SubmitIdeaModal.tsx`.
  - Updated `DashboardView.tsx` so the first dashboard column displays **Priority for review** (with a `Priority` badge) whenever priority items are pending review, falling back to **Awaiting manager review** / **Needs your approval** otherwise.
- **Board Card & Column Refinements (`PipelineBoard.tsx`)**:
  - Prioritized `Creating` (`in_production`) items at the top of the **Approved and in production** column.
  - Removed the assignee label from board cards and moved the status indicator to the card footer as a colored pill alongside the submitted date and draft version.
- **Expanded Category Grid View & Animations**:
  - Clicking **Show more** on any `/board` category hides the other columns and expands all items of that category into a responsive 1–4 column grid with an **All categories** back button.
  - Added smooth `.animate-board-view` and staggered `.animate-board-card` CSS animations in `src/app/globals.css` with `prefers-reduced-motion: reduce` support.



## [2026-11-26] - Workflow Progress Bar, Atomic Draft Uploads, Status Badge Theming & Auth Reliability

### 📈 Workflow Progress Bar & Checkpoints

- **Five-Checkpoint Pipeline Progress Indicator**:
  - Implemented `WorkflowProgressBar` component at the top of `ContentDetailView`, displaying real-time progression across 5 milestones:
    1. **Idea approved** (`approved_for_production`)
    2. **In production** (`in_production`)
    3. **Final review** (`draft_review`, or **Changes requested** with rework indicator when `changes_requested`)
    4. **Ready to post** (`approved_to_post`)
    5. **Posted** (`posted`)
  - Displays progress track, step counter (`Step X of 5 · <status>`), completed checkmarks, active step ring indicator, and upcoming checkpoint numbers.
  - Automatically hidden for unapproved ideas (`idea_pending` and `idea_rejected`).
  - Added unit test coverage for `getWorkflowProgress` across all 8 workflow statuses in `src/lib/workflow.test.ts`.

---

### 🎨 Status Badge Theming & Dark Mode Contrast Fix

- **Reusable Semantic Status Badge Classes**:
  - Added dedicated status classes in `src/app/globals.css`: `.status-pill-emerald`, `.status-pill-sky`, `.status-pill-amber`, `.status-pill-rose`, and `.status-pill-orange`.
  - Fixed specificity clashing with `.responsive-data-table tbody td` by providing explicit colors with consistent high contrast:
    - **Light Mode**: High-contrast dark text on soft pastel backgrounds (e.g. `#065f46` emerald, `#075985` sky, `#78350f` amber, `#9f1239` rose, `#9a3412` orange).
    - **Dark Mode**: Luminous text on subtle translucent tinted backgrounds (e.g. `#a7f3d0` emerald, `#bae6fd` sky, `#fde68a` amber, `#fecdd3` rose, `#fed7aa` orange).
- **Theme Class Synchronization**:
  - Updated `ThemeContext.tsx` and the inline FOUC prevention script in `src/app/layout.tsx` to keep `document.documentElement.classList.add('dark')` / `remove('dark')` in sync alongside `<meta name="color-scheme">`.
  - Refactored `STATUS_META` in `src/lib/workflow.ts` to reference the semantic status pill classes.

---

### 📤 Atomic Draft Submissions & File Preview Enhancements

- **Atomic Firestore Draft Submissions**:
  - Refactored `submitDraftFile` and `submitDraftLink` in `src/hooks/useContentItems.ts` to use Firestore `writeBatch`, atomically updating `contentItems/{itemId}`, creating the new draft document in `drafts`, and adding the audit entry in `comments` in a single transaction.
  - Added safe character bounds for `actorName` (≤ 100), `notes` (≤ 2000), `fileName` (≤ 200), and `mimeType` (≤ 100) to ensure compliance with Firestore security rules.
  - Added error handling listeners to `useItemSubcollections`.
- **Draft Preview & Re-Upload Flow**:
  - Updated `DraftPreviewCard.tsx` to convert PDF data URLs to managed `Blob` object URLs, fixing iframe PDF rendering issues.
  - Added "Submitted draft" card showing the active version and draft type, with a toggleable "Re-upload & submit" flow.
  - Positioned submission errors directly above the submit button in `ContentDetailView.tsx` for immediate visibility.
- **Live Cloud Firestore Rules Deployment**:
  - Deployed updated `firestore.rules` to live project `manan-content-management`, enabling `latestDraftKind`, `latestDraftName`, and PDF/image uploads in production.
  - Expanded security rules unit tests in `tests/firestore.rules.test.ts` to verify `writeBatch` file uploads and re-uploads in `draft_review`.

---

### ⚡ Search Debouncing

- **Smooth Input Debouncing**:
  - Created `useDebounce` hook (250ms delay).
  - Integrated debounced search filtering across both the Channel Content table (`src/components/views/ContentView.tsx`) and the Kanban Board (`src/app/board/page.tsx`), preventing unnecessary re-renders during fast typing.

---

### 🔑 Google Authentication & Vercel Production Support

- **Authorized Production Domain**:
  - Added `manan-wellness-content-management.vercel.app` to Firebase Authentication `authorizedDomains`.
- **Popup-Blocked Fallback**:
  - Updated `signInWithGoogle` in `AuthContext.tsx` to automatically fall back to `signInWithRedirect` when popups are blocked by browsers (`auth/popup-blocked` or `auth/operation-not-supported-in-this-environment`).
  - Added `getRedirectResult(auth)` on mount to cleanly catch and report redirect auth outcomes.
- **COOP Headers**:
  - Configured `Cross-Origin-Opener-Policy: same-origin-allow-popups` in `next.config.ts` to preserve OAuth popup communication.

---

## [2026-11-25] - Studio Overhaul, Friendly Design System, Multi-Page Navigation & Review Enhancements

### 🎨 Design System & UI Overhaul (Friendly UI & YouTube Studio Layout)

- **Adopted Friendly Design System**:
  - Implemented the Friendly UI design language (`Plus Jakarta Sans` typography, soft pastel cards and accents, pill-shaped action badges, generous spacing, and approachable rounded corners).
  - Configured signature pastel color tokens: `--pastel-mint`, `--pastel-sky`, `--pastel-rose`, `--pastel-lavender`, and `--pastel-cream`.
  - Added high-contrast WCAG 2.2 AA compliant ink colors across buttons, badges, and dark mode variations.
- **YouTube Studio-Style Workspace**:
  - Full-width sticky studio header with official Manan Wellness branding, global studio search bar, and primary "Create" action.
  - Left navigation sidebar featuring channel identity, manager/member role indicators, and dedicated page links: Dashboard, Content, Board, Insights, and Settings.
  - Mobile drawer navigation support for responsive viewport transitions.

---

### 🗂️ Multi-Page Architecture & Next.js App Router

- Converted the single-page application into dedicated Next.js App Router pages:
  - `/dashboard`: High-level channel metrics, awaiting manager review queue, pipeline analytics, Creator Insider carousel, and recent studio ideas.
  - `/content`: Channel content table view with format tabs, stage filters, faceted search, and full pagination.
  - `/board`: Full-screen Kanban workflow board.
  - `/insights`: Analytical breakdown of mental health topic coverage, format distribution, team workload, and recommended next actions.
  - `/settings`: Appearance/theme preference (Light/Dark/System), team permissions, role pre-assignment, and hashtag bank.
  - `/item`: Dedicated full-page content detail view.

---

### 📝 Content Review & Multi-Tab Detail Workspace

- **Expanded Detail Workspace Tabs**:
  - **Reference post**: Split-screen view with reference details, editing notes, script links, and live 9:16 aspect ratio video/post preview.
  - **Recreated post**: Draft creation controls, script & hashtag editor, and recreated video/asset preview.
  - **Changes requested**: Dedicated tab tracking revision history, manager change requests, and inline timestamped comments (`@0:12`).
- **Flexible Draft Uploads**:
  - Added mutual exclusion support allowing creators to submit either an external video link (Google Drive, YouTube, Loom, MP4) or upload an image / PDF document (PNG, JPG, WEBP, PDF up to 650 KB) with preview.
- **9:16 Letterboxed Scroll-Free Preview**:
  - Standardized reference and recreated previews to clean 9:16 aspect ratio container with black top/bottom letterboxing and no inner scrollbars.

---

### 📊 Dashboard & Analytics Refactor

- **Creator Insider Carousel**:
  - Interactive carousel showcasing curated video tips and guides for growing social media presence with embedded YouTube player modal.
- **Pipeline KPI Summary Strip**:
  - Added Friendly pastel metric blocks highlighting published content, active production, pending reviews, and total ideas.
- **Pipeline Analytics**:
  - Visual breakdown of Gate 1 approval rates, drafts in rework, and publishing queues.

---

### 🖼️ Thumbnail Proxy API & Table Previews

- **Thumbnail Resolver & Server Proxy**:
  - Implemented `/api/thumbnail` server route to reliably proxy and extract oEmbed thumbnails from Instagram Reels and posts without client-side CORS or embed blocking.
  - Added fallback thumbnail handlers for YouTube, Google Drive, and standard video/carousel formats.
- **Table & Board Visuals**:
  - Integrated video/post thumbnail previews directly into table rows and Kanban cards.

---

### 📋 Board & Table Improvements

- **Kanban Card Streamlining**:
  - Removed dense descriptions and vertical column scrollbars from Kanban board.
  - Added progressive column pagination (`Show more` loader) displaying 4 initial items per column.
- **Content Table Pagination**:
  - Integrated configurable rows per page (10, 15, 25, 50) and page navigation controls.
- **Content Taxonomy**:
  - Renamed "Reels" category to "Reels / Shorts".
  - Introduced new dedicated "Long form" content category across filters, modals, and Firestore schema.

---

### 🔒 Firebase Auth & Security

- Resolved Google OAuth sign-in and email/password authentication handling.
- Validated two-gate Cloud Firestore security rules ensuring manager-only approvals for Gate 1 (idea approval) and Gate 2 (final draft cut).
