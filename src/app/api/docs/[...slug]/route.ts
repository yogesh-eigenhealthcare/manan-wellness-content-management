import { NextResponse, type NextRequest } from "next/server";
import { isValidDocSlug, readDoc } from "@/lib/server/docs";
import { errorResponseBody, HttpError, requireMember } from "@/lib/server/requestAuth";

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Team-only: one markdown doc (frontmatter + body) from src/contents. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string[] }> }
) {
  try {
    await requireMember(req);
    const slug = (await params).slug.map(safeDecode).join("/");
    if (!isValidDocSlug(slug)) throw new HttpError(404, "Doc not found.");
    const doc = await readDoc(slug);
    if (!doc) throw new HttpError(404, "Doc not found.");
    return NextResponse.json({ doc }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    const { status, body } = errorResponseBody(err);
    return NextResponse.json(body, { status });
  }
}
