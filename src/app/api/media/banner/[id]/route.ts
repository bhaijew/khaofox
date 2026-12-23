import { NextResponse } from "next/server";
import { fetchMediaFromDb } from "@/lib/media-fetch";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const result = await fetchMediaFromDb(
    `banner:${id}`,
    "home_banners",
    "image_url",
    "id",
    id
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
