import { NextResponse } from "next/server";
import { invalidateReviewsCache, type RestaurantReview } from "@/app/api/reviews/route";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET() {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const res = await query<{
      id: string;
      customer_name: string;
      rating: number;
      comment: string | null;
      partner_reply: string | null;
      partner_replied_at: string | null;
      created_at: string;
    }>(
      `SELECT id, customer_name, rating, comment, partner_reply,
              partner_replied_at::text AS partner_replied_at,
              created_at::text AS created_at
       FROM reviews
       WHERE restaurant_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [session.restaurantId]
    );

    const reviews: RestaurantReview[] = res.rows.map((r) => ({
      id: r.id,
      customerName: r.customer_name,
      rating: r.rating,
      comment: r.comment,
      partnerReply: r.partner_reply ?? null,
      partnerRepliedAt: r.partner_replied_at ?? null,
      createdAt: r.created_at,
    }));

    return NextResponse.json(
      { reviews },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not load customer reviews." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { reviewId?: unknown; reply?: unknown };
  try {
    body = (await request.json()) as { reviewId?: unknown; reply?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const reviewId = typeof body.reviewId === "string" ? body.reviewId.trim() : "";
  if (!UUID_RE.test(reviewId)) {
    return NextResponse.json({ error: "Invalid review ID." }, { status: 400 });
  }

  const replyText =
    typeof body.reply === "string" && body.reply.trim().length > 0
      ? body.reply.trim().slice(0, 500)
      : null;

  try {
    const res = await query<{
      id: string;
      partner_reply: string | null;
      partner_replied_at: string | null;
    }>(
      `UPDATE reviews
       SET partner_reply = $1,
           partner_replied_at = CASE WHEN $1::text IS NULL THEN NULL ELSE NOW() END
       WHERE id = $2 AND restaurant_id = $3
       RETURNING id, partner_reply, partner_replied_at::text AS partner_replied_at`,
      [replyText, reviewId, session.restaurantId]
    );

    const row = res.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Review not found." }, { status: 404 });
    }

    invalidateReviewsCache(session.restaurantSlug);

    return NextResponse.json({
      ok: true,
      id: row.id,
      partnerReply: row.partner_reply,
      partnerRepliedAt: row.partner_replied_at,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not save reply." },
      { status: 500 }
    );
  }
}
