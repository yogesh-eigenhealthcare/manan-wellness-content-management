import { NextResponse, type NextRequest } from "next/server";
import { ADAPTERS, redirectUriFor } from "@/lib/server/social";
import { missingEnv } from "@/lib/server/social/types";
import { errorResponseBody, requireManager } from "@/lib/server/requestAuth";
import { SOCIAL_PLATFORMS } from "@/types/social";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Manager-only: which platforms are configured on the server, and their redirect URIs. */
export async function GET(req: NextRequest) {
  try {
    await requireManager(req);
    // Reaching this point means Firebase Admin already authenticated (requireManager
    // read Firestore), either via FIREBASE_SERVICE_ACCOUNT_KEY or
    // GOOGLE_APPLICATION_CREDENTIALS, so only the social-specific secrets are checked.
    const common = ["SOCIAL_TOKEN_ENCRYPTION_KEY", "CRON_SECRET"].filter(
      (n) => !process.env[n]?.trim()
    );
    return NextResponse.json({
      common,
      youtubeApiKey: Boolean(process.env.YOUTUBE_API_KEY?.trim()),
      platforms: SOCIAL_PLATFORMS.map((p) => ({
        platform: p,
        missing: missingEnv(ADAPTERS[p]),
        redirectUri: redirectUriFor(p, req.nextUrl.origin),
      })),
    });
  } catch (err) {
    const { status, body } = errorResponseBody(err);
    return NextResponse.json(body, { status });
  }
}
