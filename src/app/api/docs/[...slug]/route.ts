import { NextResponse, type NextRequest } from "next/server";
import { isValidDocSlug, readDoc, readPdf } from "@/lib/server/docs";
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

/**
 * Team-only: one doc from src/contents as JSON (metadata + markdown body).
 * With `?file=1`, the bytes of a PDF doc instead.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string[] }> }
) {
  try {
    await requireMember(req);
    const slug = (await params).slug.map(safeDecode).join("/");
    if (!isValidDocSlug(slug)) throw new HttpError(404, "Doc not found.");
    if (req.nextUrl.searchParams.get("file") === "1") {
      const pdf = await readPdf(slug);
      if (!pdf) throw new HttpError(404, "PDF not found.");
      return new NextResponse(pdf, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": "inline",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, no-store",
        },
      });
    }
    const doc = await readDoc(slug);
    if (!doc) throw new HttpError(404, "Doc not found.");
    return NextResponse.json({ doc }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    const { status, body } = errorResponseBody(err);
    return NextResponse.json(body, { status });
  }
}
