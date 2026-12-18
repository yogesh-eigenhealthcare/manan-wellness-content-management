# Manan Wellness Content Studio

Two-gate Instagram Reel & Content Approval Platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Firebase Authentication**, **Cloud Firestore**, and **Firebase Hosting** (`manan-content-management`).

## Workflow (Two Approval Gates)

1. **Gate 1 — Idea Review**: Any team member submits a reference reel/carousel link, topic, effort level, CTA, and adaptation idea (`idea_pending`). Only a **Manager** can approve it for recreation (`approved_for_production`) or park/decline it (`idea_rejected`).
2. **Production & Draft Link**: Team members work on approved items (`in_production`), edit inline scripts/hashtags or link Google Docs, and paste a recreated draft video link (`draft_review`) — supporting Google Drive, YouTube/Shorts, Vimeo, Loom, Streamable, and direct `.mp4` links.
3. **Gate 2 — Final Video Review**: The **Manager** watches the reference video and the recreated draft **side-by-side**, then approves for posting (`approved_to_post`) or requests changes (`changes_requested`) so the team can submit `v2`, `v3`, etc.
4. **Publishing**: Team copies caption + hashtags and marks the item `posted` with the live Instagram link.

---

## Adding the Marketing Manager Email (Before or After Launch)

1. Open `scripts/managers.json` and add the manager's email address:
   ```json
   {
     "managers": [
       {
         "email": "manager@mananwellness.com",
         "teamTag": "Marketing Manager"
       }
     ]
   }
   ```
2. Run:
   ```bash
   npm run seed:managers
   ```
   *(Or pass an email directly: `node scripts/seed-managers.mjs --email=manager@mananwellness.com`.)*
3. Once at least one Manager is signed in, they can also promote/demote team members and manage pre-assigned emails directly in the **Team Roles** modal inside the app.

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

**How it works:** a manager connects each account once from **Settings → Connected social accounts**. The server (Next.js route handlers on Vercel) stores the OAuth tokens encrypted in `socialTokens`, which clients can never read. A daily Vercel Cron job (`vercel.json`, 01:30 UTC) calls `/api/social/sync`, which writes `socialAccounts`, `socialDaily/{platform}_{date}` and `socialPosts/{platform}_{postId}`. The page reads those snapshots live. Posts are linked to studio items by matching the item's published link (set with "Mark posted").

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

**YouTube without signing in to the channel (channel ID mode):** if company policy doesn't allow OAuth access to the channel, create an **API key** instead. In Google Cloud, go to APIs & Services → Credentials → Create credentials → API key, and restrict it to "YouTube Data API v3". Set `YOUTUBE_API_KEY`. In Settings, a manager then pastes the channel ID (`UC...`), @handle or channel link and clicks **Add channel**. This mode reads public numbers only: subscribers (YouTube rounds them), total views, and each video's views, likes and comments. Daily views and subscriber change are worked out from one day's sync to the next, so they start the day after the channel is added. Watch time is not available in this mode. No OAuth consent screen, scopes or verification are needed.

While a Meta app is in development mode, only people with a role on the app can connect. Because we read our own accounts, Standard Access is enough and no App Review is needed.

### 3. Connect and check

1. Open **Settings → Connected social accounts** as a manager and click **Connect** for each platform. The first sync runs right away and backfills 28 days.
2. Open **Social Media Insights**. Managers can click **Refresh now** at any time.
3. Locally, set the same variables in `.env.local`, use `http://localhost:3000/api/social/callback/<platform>` as an extra redirect URI, and trigger a sync with `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/social/sync`.

**Platform limits to know:** Instagram keeps account metrics for about 90 days, and some need 100 or more followers. Meta has replaced most "reach" and "impressions" metrics with "views". YouTube Analytics data arrives 2 to 3 days late. Each sync re-reads the last 7 days so late numbers fill in.

## Docs (`/docs`)

Team docs are markdown files in `src/contents/`. Add or edit a `.md` file, commit and deploy, and it appears on the **Docs** page for signed-in team members. The page lists every doc in a grid or list view, with search, a category filter and sorting (newest first by default; docs without a `date` go last). Sub-folders become categories. Opening a doc shows its table of contents on the left. Optional frontmatter:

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

Link between docs with relative paths such as `[Tone](tone.md)`. Images should live in `public/` and be linked as `/images/...`.
