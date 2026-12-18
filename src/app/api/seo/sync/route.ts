import { NextResponse, type NextRequest } from "next/server";
import { syncSeo, type SeoPart } from "@/lib/server/seo/sync";
import { errorResponseBody, HttpError, isCronRequest, requireManager } from "@/lib/server/requestAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Daily Vercel Cron: Search Console + AI visits daily, the site audit about weekly. */
export async function GET(req: NextRequest) {
  if (!isCronRequest(req)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const results = await syncSeo("scheduled");
  return NextResponse.json({ results });
}

const PARTS: Record<string, SeoPart[]> = {
  audit: ["audit"],
  search: ["search"],
  all: ["search", "audit"],
};

/** Manager "Run audit" / "Refresh". Body: { part?: "audit" | "search" | "all" } */
export async function POST(req: NextRequest) {
  try {
    await requireManager(req);
    const body = (await req.json().catch(() => ({}))) as { part?: unknown };
    const part = body.part === undefined ? "all" : body.part;
    if (typeof part !== "string" || !(part in PARTS)) throw new HttpError(400, "Unknown part.");
    const results = await syncSeo(PARTS[part]);
    return NextResponse.json({ results });
  } catch (err) {
    const { status, body } = errorResponseBody(err);
    return NextResponse.json(body, { status });
  }
}
