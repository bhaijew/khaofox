import { after, NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { getPool, query } from "@/lib/db";
import { enforceRateLimit } from "@/lib/rate-limit";
import { publishReviewUpdate } from "@/lib/realtime";
import { invalidateRestaurantCache } from "@/lib/restaurants";

export interface RestaurantReview {
  id: string;
  customerName: string;
  rating: number;
  comment: string | null;
  partnerReply: string | null;
  partnerRepliedAt: string | null;
  customerReply?: string | null;
  customerRepliedAt?: string | null;
  isMine?: boolean;
  createdAt: string;
}

interface InternalCachedReview extends RestaurantReview {
  customerId: string | null;
}

const REVIEWS_FRESH_TTL_MS = 30_000;
const REVIEWS_STALE_TTL_MS = 180_000;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const reviewsGlobal = globalThis as unknown as {
  zeelemaReviewsCache?: Map<
    string,
    { data: InternalCachedReview[]; freshUntil: number; staleUntil: number }
  >;
  zeelemaReviewsInFlight?: Map<string, Promise<InternalCachedReview[]>>;
};

export function invalidateReviewsCache(slug?: string) {
  if (slug) {
    reviewsGlobal.zeelemaReviewsCache?.delete(slug.trim().toLowerCase());
  } else {
    reviewsGlobal.zeelemaReviewsCache?.clear();
  }
}

async function fetchReviewsFromDb(slug: string): Promise<InternalCachedReview[]> {
  const result = await query<{
    id: string;
    customer_id: string | null;
    customer_name: string;
    rating: number;
    comment: string | null;
    partner_reply: string | null;
    partner_replied_at: string | null;
    customer_reply: string | null;
    customer_replied_at: string | null;
    created_at: string;
  }>(
    `SELECT rv.id, rv.customer_id, rv.customer_name, rv.rating, rv.comment,
            rv.partner_reply, rv.partner_replied_at::text AS partner_replied_at,
            rv.customer_reply, rv.customer_replied_at::text AS customer_replied_at,
            rv.created_at::text AS created_at
     FROM reviews rv
     INNER JOIN restaurants r ON r.id = rv.restaurant_id
     WHERE r.slug = $1 AND r.is_active = TRUE
     ORDER BY rv.created_at DESC
     LIMIT 30`,
    [slug]
  );

  return result.rows.map((r) => ({
    id: r.id,
    customerId: r.customer_id ?? null,
    customerName: r.customer_name,
    rating: r.rating,
    comment: r.comment,
    partnerReply: r.partner_reply ?? null,
    partnerRepliedAt: r.partner_replied_at ?? null,
    customerReply: r.customer_reply ?? null,
    customerRepliedAt: r.customer_replied_at ?? null,
    createdAt: r.created_at,
  }));
}

function toPublicReviews(
  rows: InternalCachedReview[],
  viewerCustomerId: string | null
): RestaurantReview[] {
  return rows.map(({ customerId, ...rest }) => ({
    ...rest,
    isMine: Boolean(viewerCustomerId && customerId === viewerCustomerId),
  }));
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug")?.trim().toLowerCase() ?? "";

  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return NextResponse.json({ reviews: [] });
  }

  const customerSession = await getCustomerSession();
  const viewerId = customerSession?.customerId ?? null;

  if (!reviewsGlobal.zeelemaReviewsCache) {
    reviewsGlobal.zeelemaReviewsCache = new Map();
  }
  if (!reviewsGlobal.zeelemaReviewsInFlight) {
    reviewsGlobal.zeelemaReviewsInFlight = new Map();
  }

  const cache = reviewsGlobal.zeelemaReviewsCache;
  const inFlight = reviewsGlobal.zeelemaReviewsInFlight;
  const now = Date.now();
  const cached = cache.get(slug);

  const refresh = () => {
    const existing = inFlight.get(slug);
    if (existing) return existing;
    const p = fetchReviewsFromDb(slug)
      .then((rows) => {
        if (cache.size >= 300) cache.clear();
        const t = Date.now();
        cache.set(slug, {
          data: rows,
          freshUntil: t + REVIEWS_FRESH_TTL_MS,
          staleUntil: t + REVIEWS_STALE_TTL_MS,
        });
        return rows;
      })
      .finally(() => {
        inFlight.delete(slug);
      });
    inFlight.set(slug, p);
    return p;
  };

  const cacheHeader = viewerId
    ? "private, no-store"
    : "public, s-maxage=15, stale-while-revalidate=60";

  try {
    if (cached && now < cached.freshUntil) {
      return NextResponse.json(
        { reviews: toPublicReviews(cached.data, viewerId) },
        { headers: { "Cache-Control": cacheHeader } }
      );
    }
    if (cached && now < cached.staleUntil) {
      void refresh().catch(() => {});
      return NextResponse.json(
        { reviews: toPublicReviews(cached.data, viewerId) },
        { headers: { "Cache-Control": cacheHeader } }
      );
    }
    const reviews = await refresh();
    return NextResponse.json(
      { reviews: toPublicReviews(reviews, viewerId) },
      { headers: { "Cache-Control": cacheHeader } }
    );
  } catch {
    return NextResponse.json({ reviews: [] });
  }
}

export async function POST(request: Request) {
  const customerSession = await getCustomerSession();
  if (!customerSession) {
    return NextResponse.json(
      { error: "Please log in to write a review.", requireLogin: true },
      { status: 401 }
    );
  }

  const limited = enforceRateLimit(
    `review:customer:${customerSession.customerId}`,
    5,
    15 * 60_000
  );
  if (limited) return limited;

  let body: {
    restaurantSlug?: unknown;
    customerName?: unknown;
    rating?: unknown;
    comment?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const restaurantSlug =
    typeof body.restaurantSlug === "string"
      ? body.restaurantSlug.trim().toLowerCase()
      : "";
  const customerName =
    typeof body.customerName === "string" && body.customerName.trim().length >= 2
      ? body.customerName.trim().slice(0, 120)
      : customerSession.name.trim().slice(0, 120);
  const rating = typeof body.rating === "number" ? Math.round(body.rating) : 0;
  const comment =
    typeof body.comment === "string" && body.comment.trim()
      ? body.comment.trim().slice(0, 400)
      : null;

  if (
    !restaurantSlug ||
    customerName.length < 2 ||
    customerName.length > 120 ||
    rating < 1 ||
    rating > 5
  ) {
    return NextResponse.json(
      { error: "Please provide your name and a rating between 1 and 5." },
      { status: 400 }
    );
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const restRes = await client.query<{ id: string }>(
      `SELECT id FROM restaurants WHERE slug = $1 AND is_active = TRUE LIMIT 1`,
      [restaurantSlug]
    );
    const restaurant = restRes.rows[0];
    if (!restaurant) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Restaurant not found." },
        { status: 404 }
      );
    }

    // Prevent review flooding: max 1 review per customer per restaurant every 24h
    const dupCheck = await client.query<{ id: string }>(
      `SELECT id FROM reviews
       WHERE restaurant_id = $1
         AND customer_id = $2
         AND created_at > NOW() - INTERVAL '24 hours'
       LIMIT 1`,
      [restaurant.id, customerSession.customerId]
    );
    if (dupCheck.rows.length > 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "You have already reviewed this restaurant today." },
        { status: 429 }
      );
    }

    const insertRes = await client.query<{
      id: string;
      customer_name: string;
      rating: number;
      comment: string | null;
      created_at: string;
    }>(
      `INSERT INTO reviews (restaurant_id, customer_id, customer_phone, customer_name, rating, comment)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, customer_name, rating, comment, created_at::text AS created_at`,
      [
        restaurant.id,
        customerSession?.customerId ?? null,
        customerSession?.phone ?? null,
        customerName,
        rating,
        comment,
      ]
    );

    const avgRes = await client.query<{ avg_rating: string; total_reviews: number }>(
      `SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0.0)::text AS avg_rating,
              COUNT(*)::int AS total_reviews
       FROM reviews
       WHERE restaurant_id = $1`,
      [restaurant.id]
    );
    const newRating = Number(avgRes.rows[0]?.avg_rating ?? rating);
    const reviewCount = avgRes.rows[0]?.total_reviews ?? 1;

    await client.query(
      `UPDATE restaurants SET rating = $1, updated_at = NOW() WHERE id = $2`,
      [newRating, restaurant.id]
    );

    await client.query("COMMIT");

    reviewsGlobal.zeelemaReviewsCache?.delete(restaurantSlug);
    invalidateRestaurantCache(restaurantSlug);

    after(async () => {
      await publishReviewUpdate({
        slug: restaurantSlug,
        rating: newRating,
        reviewCount,
        updatedAt: new Date().toISOString(),
      });
    });

    const row = insertRes.rows[0];
    return NextResponse.json(
      {
        review: {
          id: row.id,
          customerName: row.customer_name,
          rating: row.rating,
          comment: row.comment,
          partnerReply: null,
          partnerRepliedAt: null,
          customerReply: null,
          customerRepliedAt: null,
          isMine: Boolean(customerSession?.customerId),
          createdAt: row.created_at,
        },
        newRating,
        reviewCount,
      },
      { status: 201 }
    );
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Could not submit review." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}

export async function PATCH(request: Request) {
  const customerSession = await getCustomerSession();
  if (!customerSession) {
    return NextResponse.json(
      { error: "Please log in to reply to a restaurant response." },
      { status: 401 }
    );
  }

  let body: { reviewId?: unknown; customerReply?: unknown };
  try {
    body = (await request.json()) as {
      reviewId?: unknown;
      customerReply?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const reviewId = typeof body.reviewId === "string" ? body.reviewId.trim() : "";
  if (!UUID_RE.test(reviewId)) {
    return NextResponse.json({ error: "Invalid review ID." }, { status: 400 });
  }

  const replyText =
    typeof body.customerReply === "string" && body.customerReply.trim().length > 0
      ? body.customerReply.trim().slice(0, 400)
      : null;

  try {
    const res = await query<{
      id: string;
      customer_reply: string | null;
      customer_replied_at: string | null;
      restaurant_slug: string;
    }>(
      `UPDATE reviews rv
       SET customer_reply = $1,
           customer_replied_at = CASE WHEN $2::boolean THEN NOW() ELSE NULL END
       FROM restaurants r
       WHERE rv.id = $3
         AND rv.restaurant_id = r.id
         AND rv.customer_id = $4
       RETURNING rv.id, rv.customer_reply, rv.customer_replied_at::text AS customer_replied_at, r.slug AS restaurant_slug`,
      [replyText, Boolean(replyText), reviewId, customerSession.customerId]
    );

    const row = res.rows[0];
    if (!row) {
      return NextResponse.json(
        { error: "Review not found or does not belong to your account." },
        { status: 404 }
      );
    }

    invalidateReviewsCache(row.restaurant_slug);

    after(async () => {
      try {
        const statsRes = await query<{ rating: string; cnt: number }>(
          `SELECT COALESCE(ROUND(AVG(rv.rating)::numeric, 1), 0.0)::text AS rating, COUNT(*)::int AS cnt
           FROM reviews rv
           INNER JOIN restaurants r ON r.id = rv.restaurant_id
           WHERE r.slug = $1`,
          [row.restaurant_slug]
        );
        await publishReviewUpdate({
          slug: row.restaurant_slug,
          rating: Number(statsRes.rows[0]?.rating ?? 0),
          reviewCount: statsRes.rows[0]?.cnt ?? 0,
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // Non-fatal
      }
    });

    return NextResponse.json({
      ok: true,
      id: row.id,
      customerReply: row.customer_reply,
      customerRepliedAt: row.customer_replied_at,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not save your reply." },
      { status: 500 }
    );
  }
}
