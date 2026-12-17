import { NextResponse, type NextRequest } from "next/server";
import { syncAllAnalytics } from "@/lib/server/analytics/sync";
import { errorResponseBody, HttpError, isCronRequest, requireManager } from "@/lib/server/requestAuth";
import { ANALYTICS_SOURCES, isAnalyticsSource } from "@/types/analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Daily Vercel Cron entry point (Authorization: Bearer $CRON_SECRET). */
export async function GET(req: NextRequest) {
  if (!isCronRequest(req)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const results = await syncAllAnalytics();
  return NextResponse.json({ results });
}

/** Manager "Refresh now". Body: { source?: AnalyticsSource } */
export async function POST(req: NextRequest) {
  try {
    await requireManager(req);
    const body = (await req.json().catch(() => ({}))) as { source?: unknown };
    if (body.source !== undefined && !isAnalyticsSource(body.source)) {
      throw new HttpError(400, "Unknown analytics source.");
    }
    const sources = isAnalyticsSource(body.source) ? [body.source] : ANALYTICS_SOURCES;
    const results = await syncAllAnalytics(sources);
    return NextResponse.json({ results });
  } catch (err) {
    const { status, body } = errorResponseBody(err);
    return NextResponse.json(body, { status });
  }
}
