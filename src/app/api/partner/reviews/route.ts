import { after, NextResponse } from "next/server";
import { invalidateReviewsCache, type RestaurantReview } from "@/app/api/reviews/route";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { publishReviewUpdate } from "@/lib/realtime";
import { sendWhatsAppMessage } from "@/lib/whatsapp";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveSiteUrl(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  try {
    return new URL(request.url).origin.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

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
      customer_reply: string | null;
      customer_replied_at: string | null;
      created_at: string;
    }>(
      `SELECT id, customer_name, rating, comment, partner_reply,
              partner_replied_at::text AS partner_replied_at,
              customer_reply, customer_replied_at::text AS customer_replied_at,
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
      customerReply: r.customer_reply ?? null,
      customerRepliedAt: r.customer_replied_at ?? null,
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
      customer_name: string;
      customer_phone: string | null;
      customer_id: string | null;
      partner_reply: string | null;
      partner_replied_at: string | null;
    }>(
      `UPDATE reviews
       SET partner_reply = $1,
           partner_replied_at = CASE WHEN $2::boolean THEN NOW() ELSE NULL END
       WHERE id = $3 AND restaurant_id = $4
       RETURNING id, customer_name, customer_phone, customer_id, partner_reply, partner_replied_at::text AS partner_replied_at`,
      [replyText, Boolean(replyText), reviewId, session.restaurantId]
    );

    const row = res.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Review not found." }, { status: 404 });
    }

    invalidateReviewsCache(session.restaurantSlug);

    after(async () => {
      try {
        const statsRes = await query<{ rating: string; cnt: number }>(
          `SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0.0)::text AS rating, COUNT(*)::int AS cnt
           FROM reviews WHERE restaurant_id = $1`,
          [session.restaurantId]
        );
        await publishReviewUpdate({
          slug: session.restaurantSlug,
          rating: Number(statsRes.rows[0]?.rating ?? 0),
          reviewCount: statsRes.rows[0]?.cnt ?? 0,
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // Non-fatal
      }
    });

    // Notify customer on WhatsApp in background (zero delay for Partner save!)
    if (replyText) {
      const siteUrl = resolveSiteUrl(request);
      const profileReviewsUrl = siteUrl
        ? `${siteUrl}/profile#reviews`
        : "/profile#reviews";

      after(async () => {
        try {
          let phone = row.customer_phone?.trim() || "";
          if (!phone && row.customer_id) {
            const cRes = await query<{ phone: string }>(
              `SELECT phone FROM customers WHERE id = $1 LIMIT 1`,
              [row.customer_id]
            );
            phone = cRes.rows[0]?.phone?.trim() || "";
          }
          if (!phone) return;
          const msg = [
            `💬 *${session.restaurantName} replied to your review on Chaskbox!*`,
            ``,
            `_"${replyText}"_`,
            ``,
            `Reply back or view your reviews: ${profileReviewsUrl}`,
          ].join("\n");
          await sendWhatsAppMessage(phone, msg);
        } catch {
          // Non-fatal background notification
        }
      });
    }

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
