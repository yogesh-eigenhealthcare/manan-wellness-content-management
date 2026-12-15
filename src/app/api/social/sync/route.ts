import { NextResponse, type NextRequest } from "next/server";
import { syncAll } from "@/lib/server/social/sync";
import { errorResponseBody, HttpError, isCronRequest, requireManager } from "@/lib/server/requestAuth";
import { isSocialPlatform, SOCIAL_PLATFORMS } from "@/types/social";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Daily Vercel Cron entry point (Authorization: Bearer $CRON_SECRET). */
export async function GET(req: NextRequest) {
  if (!isCronRequest(req)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const results = await syncAll();
  return NextResponse.json({ results });
}

/** Manager "Refresh now". Body: { platform?: SocialPlatform } */
export async function POST(req: NextRequest) {
  try {
    await requireManager(req);
    const body = (await req.json().catch(() => ({}))) as { platform?: unknown };
    if (body.platform !== undefined && !isSocialPlatform(body.platform)) {
      throw new HttpError(400, "Unknown platform.");
    }
    const platforms = isSocialPlatform(body.platform) ? [body.platform] : SOCIAL_PLATFORMS;
    const results = await syncAll(platforms);
    return NextResponse.json({ results });
  } catch (err) {
    const { status, body } = errorResponseBody(err);
    return NextResponse.json(body, { status });
  }
}
