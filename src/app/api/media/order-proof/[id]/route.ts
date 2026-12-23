import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { fetchMediaFromDb } from "@/lib/media-fetch";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const [partnerSession, adminSession] = await Promise.all([
    getPartnerSession(),
    getAdminSession(),
  ]);

  if (!partnerSession && !adminSession) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    if (!adminSession && partnerSession) {
      const ownerCheck = await query<{ restaurant_id: string }>(
        `SELECT restaurant_id FROM orders WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (ownerCheck.rows[0]?.restaurant_id !== partnerSession.restaurantId) {
        return new NextResponse("Forbidden", { status: 403 });
      }
    }

    const res = await fetchMediaFromDb(
      `order-proof:${id}`,
      "orders",
      "payment_proof_url",
      "id",
      id
    );

    if (!res) {
      return new NextResponse("Not Found", { status: 404 });
    }

    if (res.redirectUrl) {
      return NextResponse.redirect(new URL(res.redirectUrl, _request.url));
    }

    if (res.media) {
      return new NextResponse(new Uint8Array(res.media.buffer), {
        status: 200,
        headers: {
          "Content-Type": res.media.mime,
          "Cache-Control": "private, max-age=3600",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'; sandbox",
        },
      });
    }

    return new NextResponse("Not Found", { status: 404 });
  } catch {
    return new NextResponse("Error", { status: 500 });
  }
}
