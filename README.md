# Manan Wellness Content Studio

Two-gate Instagram Reel & Content Approval Platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Firebase Authentication**, **Cloud Firestore**, and **Firebase Hosting** (`manan-content-management`).

## Workflow (Two Approval Gates)

1. **Gate 1 — Idea Review**: A Creator or Admin submits a reference link, topic, effort level, CTA, and adaptation idea (**Idea**). An **Approver** or Admin approves it (**Approved idea**) or parks it.
2. **Production & Draft Link**: Creators work on approved ideas, edit scripts and hashtags, and submit a draft (**Content for review**) — Google Drive, YouTube/Shorts, Vimeo, Loom, Streamable, direct `.mp4` links, or an image/PDF upload.
3. **Gate 2 — Final Video Review**: An **Approver** or Admin approves the draft (**Ready to post**) or requests changes (**Changes requested**). A revised draft moves to **Changes done** and is reviewed again.
4. **Publishing**: A Creator or Admin copies caption + hashtags and marks the item **Posted** with the live Instagram link.

---

## Roles

| Role | Can do |
| --- | --- |
| **Admin** | Everything, including managing roles, connected accounts and deleting items. |
| **Creator** | Submit ideas, edit references and scripts, upload drafts, mark posted, read comments. |
| **Approver** | Comment, approve ideas and drafts, request changes. |

Access is invite-only. An admin adds each person by email in **Settings → Team roles and permissions**; nobody else can create a profile or read any data. Google sign-in works straight away, while email/password accounts must verify their address first. Admins can change roles or remove members there.

These rules are enforced by `firestore.rules`, so deploy them with the app: `npx firebase-tools deploy --only firestore:rules`. Accounts stored as `manager` or `member` are treated as Admin and Creator.

Suggested assignees are the signed-in users with the Approver role.

## Adding the first Admin

1. Add the email address to `scripts/managers.json`:
   ```json
   { "managers": [{ "email": "admin@mananwellness.com", "teamTag": "Admin" }] }
   ```
2. Run `npm run seed:managers` *(or `node scripts/seed-managers.mjs --email=admin@mananwellness.com`)*.

```bash
GOOGLE_APPLICATION_CREDENTIALS="./scripts/service-account.json" npm run seed:managers
```
---

## Importing Your Google Sheet Data

The deduplicated marketing data from `Manan_wellness_content` (excluding clinical patient tabs `pt_list` and `Manan_wellness_clinic`) is stored in `scripts/data/sheet-export.json`:
- **100 deduplicated content items** (merging `Reel_content`, `Reels_post`, and `Post_content `, with `"done"` rows mapped to `approved_to_post`)
- **6 hashtag preset groups** from `Hashtags`

To import into live Firestore (requires `GOOGLE_APPLICATION_CREDENTIALS` or Application Default Credentials):
```bash
npm run import:sheet
```

```bash
GOOGLE_APPLICATION_CREDENTIALS="./scripts/service-account.json" npm run import:sheet
```

---

## Local Development & Verification

```bash
# Run unit tests (workflow, video embeds, sheet parser)
npm test

# Run Firestore security rules tests against the local emulator
npm run test:rules

# Typecheck and build static export for Firebase Hosting (outputs to out/)
npm run typecheck && npm run build

# Run local Auth + Firestore emulators (in terminal 1)
npm run emulators

# Run Next.js dev server against local emulators (in terminal 2)
NEXT_PUBLIC_USE_EMULATORS=true npm run dev
```

---

## Deploying to Firebase (`manan-content-management`)

1. Authenticate Firebase CLI and select the project:
   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest use manan-content-management
   ```
2. In Firebase Console (`manan-content-management`):
   - Enable **Authentication** providers: **Google** and **Email/Password**.
   - Ensure **Cloud Firestore** database is created.
3. Build and deploy Hosting + Firestore rules & indexes:
   ```bash
   npm run build
   npx -y firebase-tools@latest deploy
   ```

## Google sign-in on Vercel

Google sign-in uses a popup. If the browser blocks it, the app can redirect in the
current tab when Firebase's OAuth helper is served from the same origin.

1. In [Firebase Authentication settings](https://console.firebase.google.com/project/manan-content-management/authentication/settings), confirm that Authorized Domains includes
   `manan-wellness-content-management.vercel.app`.
2. In [Google Cloud OAuth clients](https://console.cloud.google.com/auth/clients?project=manan-content-management), open the web OAuth client used by Firebase's Google provider and add this authorized redirect URI alongside its existing entries:
   `https://manan-wellness-content-management.vercel.app/__/auth/handler`.
3. Set `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=manan-wellness-content-management.vercel.app`
   for the **Production** environment in Vercel and redeploy. The Next.js rewrites
   proxy Firebase's OAuth helper paths. Local development can keep
   `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=manan-content-management.firebaseapp.com`.

---

## Social Media Insights (YouTube, Instagram, Facebook, LinkedIn)

`/social-insights` shows followers, views, engagement and top posts pulled from each connected platform. It is separate from `/insights`, which covers the studio pipeline.

**How it works:** an admin connects each account once from **Settings → Connected social accounts**. The server (Next.js route handlers on Vercel) stores the OAuth tokens encrypted in `socialTokens`, which clients can never read. A daily Vercel Cron job (`vercel.json`, 01:30 UTC) calls `/api/social/sync`, which writes `socialAccounts`, `socialDaily/{platform}_{date}` and `socialPosts/{platform}_{postId}`. The page reads those snapshots live. Posts are linked to studio items by matching the item's published link (set with "Mark posted").

### 1. Server environment variables (Vercel → Settings → Environment Variables)

See `.env.local.example` for the full list. Required for every platform:

- `FIREBASE_SERVICE_ACCOUNT_KEY`: service account JSON (raw or base64) for `manan-content-management`.
- `SOCIAL_TOKEN_ENCRYPTION_KEY`: a long random string, for example from `openssl rand -base64 48`. If you change it, every account has to be reconnected.
- `CRON_SECRET`: any random string. Vercel Cron sends it automatically.

Then deploy Firestore rules: `npx -y firebase-tools@latest deploy --only firestore:rules`.

### 2. Platform apps

Settings shows the exact redirect URI for each platform. It has the form `https://<your-domain>/api/social/callback/<platform>`.

| Platform | Where | What to enable | Env vars |
| --- | --- | --- | --- |
| YouTube | Google Cloud console for `manan-content-management` | YouTube Data API v3 and YouTube Analytics API. OAuth consent screen with scopes `youtube.readonly` and `yt-analytics.readonly`. A Web OAuth client with the redirect URI. | `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` |
| Instagram | Meta for Developers app → "Instagram API with Instagram login" | `instagram_business_basic`, `instagram_business_manage_insights`, and the redirect URI. The account must be a Business or Creator account. | `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` (the Instagram app id and secret, not the Meta app's) |
| Facebook | Same or another Meta app → Facebook Login for Business | `pages_show_list`, `pages_read_engagement`, `read_insights`, and the redirect URI as a valid OAuth redirect | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, optional `FACEBOOK_PAGE_ID` |
| LinkedIn | LinkedIn Developer Portal | Apply for the **Community Management API**. This needs a registered company, a business email, and verification by a Page super admin. Scopes `r_organization_social` and `rw_organization_admin`. Add the redirect URI. | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, optional `LINKEDIN_ORGANIZATION_ID` |

**YouTube without signing in to the channel (channel ID mode):** if company policy doesn't allow OAuth access to the channel, create an **API key** instead. In Google Cloud, go to APIs & Services → Credentials → Create credentials → API key, and restrict it to "YouTube Data API v3". Set `YOUTUBE_API_KEY`. In Settings, an admin then pastes the channel ID (`UC...`), @handle or channel link and clicks **Add channel**. This mode reads public numbers only: subscribers (YouTube rounds them), total views, and each video's views, likes and comments. Daily views and subscriber change are worked out from one day's sync to the next, so they start the day after the channel is added. Watch time is not available in this mode. No OAuth consent screen, scopes or verification are needed.

While a Meta app is in development mode, only people with a role on the app can connect. Because we read our own accounts, Standard Access is enough and no App Review is needed.

### 3. Connect and check

1. Open **Settings → Connected social accounts** as an admin and click **Connect** for each platform. The first sync runs right away and backfills 28 days.
2. Open **Social Media Insights**. Admins can click **Refresh now** at any time.
3. Locally, set the same variables in `.env.local`, use `http://localhost:3000/api/social/callback/<platform>` as an extra redirect URI, and trigger a sync with `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/social/sync`.

**Platform limits to know:** Instagram keeps account metrics for about 90 days, and some need 100 or more followers. Meta has replaced most "reach" and "impressions" metrics with "views". YouTube Analytics data arrives 2 to 3 days late. Each sync re-reads the last 7 days so late numbers fill in.

## Docs (`/docs`)

Team docs are markdown and PDF files in `src/contents/`. Add or edit a file, commit and deploy, and it appears on the **Docs** page for signed-in team members. The page lists every doc in a grid or list view, with search, a category filter and sorting (newest first by default; docs without a `date` go last). Sub-folders become categories. Opening a doc shows its table of contents on the left. Optional frontmatter:

```yaml
---
title: Brand voice
description: How we write captions and scripts.
category: Brand   # defaults to the folder name, or "General"
date: 2026-12-18  # used for sorting (newest first by default)
tags: [brand, writing]
draft: false      # true hides the doc
---
```

**PDFs:** put a `.pdf` file in `src/contents/` and it is listed with a PDF badge and opens in the browser's PDF viewer, with buttons to open it in a new tab or download it. The title comes from the file name. To set a title, description, date or tags, add a markdown file next to it with the same name plus `.md` (for example `guide.pdf.md`) that contains only frontmatter. Keep PDFs under about 4 MB, because Vercel limits function responses to 4.5 MB. File names can use letters, numbers, spaces and `. _ - ( ) & , ' +`.

Link between docs with relative paths such as `[Tone](tone.md)` or `[Guide](guide.pdf)`. Images should live in `public/` and be linked as `/images/...`.
