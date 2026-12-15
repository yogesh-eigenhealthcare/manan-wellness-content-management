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
    const common = ["FIREBASE_SERVICE_ACCOUNT_KEY", "SOCIAL_TOKEN_ENCRYPTION_KEY", "CRON_SECRET"].filter(
      (n) => !process.env[n]?.trim()
    );
    return NextResponse.json({
      common,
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
