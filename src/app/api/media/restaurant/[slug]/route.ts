import { NextResponse } from "next/server";
import { fetchMediaFromDb } from "@/lib/media-fetch";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") === "banner" ? "banner" : "logo";
  const safeSlug = slug.trim().toLowerCase();

  if (!safeSlug || !/^[a-z0-9-]+$/.test(safeSlug)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const col = type === "banner" ? "banner_url" : "logo_url";
  const result = await fetchMediaFromDb(
    `restaurant:${safeSlug}:${type}`,
    "restaurants",
    col,
    "slug",
    safeSlug
  );

  if (!result) {
    return new NextResponse("Not found", { status: 404 });
  }
  if (result.redirectUrl) {
    return NextResponse.redirect(new URL(result.redirectUrl, request.url));
  }
  if (!result.media) {
    return new NextResponse("Not found", { status: 404 });
  }

  return new NextResponse(new Uint8Array(result.media.buffer), {
    status: 200,
    headers: {
      "Content-Type": result.media.mime,
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
