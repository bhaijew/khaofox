import { NextResponse } from "next/server";
import { getPool, query } from "@/lib/db";
import { invalidateRestaurantCache } from "@/lib/restaurants";

export interface RestaurantReview {
  id: string;
  customerName: string;
  rating: number;
  comment: string | null;
  partnerReply: string | null;
  partnerRepliedAt: string | null;
  createdAt: string;
}

const REVIEWS_FRESH_TTL_MS = 30_000;
const REVIEWS_STALE_TTL_MS = 180_000;

const reviewsGlobal = globalThis as unknown as {
  zeelemaReviewsCache?: Map<
    string,
    { data: RestaurantReview[]; freshUntil: number; staleUntil: number }
  >;
  zeelemaReviewsInFlight?: Map<string, Promise<RestaurantReview[]>>;
};

export function invalidateReviewsCache(slug?: string) {
  if (slug) {
    reviewsGlobal.zeelemaReviewsCache?.delete(slug.trim().toLowerCase());
  } else {
    reviewsGlobal.zeelemaReviewsCache?.clear();
  }
}

async function fetchReviewsFromDb(slug: string): Promise<RestaurantReview[]> {
  const result = await query<{
    id: string;
    customer_name: string;
    rating: number;
    comment: string | null;
    partner_reply: string | null;
    partner_replied_at: string | null;
    created_at: string;
  }>(
    `SELECT rv.id, rv.customer_name, rv.rating, rv.comment,
            rv.partner_reply, rv.partner_replied_at::text AS partner_replied_at,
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
    customerName: r.customer_name,
    rating: r.rating,
    comment: r.comment,
    partnerReply: r.partner_reply ?? null,
    partnerRepliedAt: r.partner_replied_at ?? null,
    createdAt: r.created_at,
  }));
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug")?.trim().toLowerCase() ?? "";

  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return NextResponse.json({ reviews: [] });
  }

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

  try {
    if (cached && now < cached.freshUntil) {
      return NextResponse.json(
        { reviews: cached.data },
        { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60" } }
      );
    }
    if (cached && now < cached.staleUntil) {
      void refresh().catch(() => {});
      return NextResponse.json(
        { reviews: cached.data },
        { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60" } }
      );
    }
    const reviews = await refresh();
    return NextResponse.json(
      { reviews },
      { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60" } }
    );
  } catch {
    return NextResponse.json({ reviews: [] });
  }
}

export async function POST(request: Request) {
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
    typeof body.customerName === "string" ? body.customerName.trim() : "";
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

    const insertRes = await client.query<{
      id: string;
      customer_name: string;
      rating: number;
      comment: string | null;
      created_at: string;
    }>(
      `INSERT INTO reviews (restaurant_id, customer_name, rating, comment)
       VALUES ($1, $2, $3, $4)
       RETURNING id, customer_name, rating, comment, created_at::text AS created_at`,
      [restaurant.id, customerName, rating, comment]
    );

    const avgRes = await client.query<{ avg_rating: string }>(
      `SELECT ROUND(AVG(rating)::numeric, 1)::text AS avg_rating
       FROM reviews
       WHERE restaurant_id = $1`,
      [restaurant.id]
    );
    const newRating = Number(avgRes.rows[0]?.avg_rating ?? rating);

    await client.query(
      `UPDATE restaurants SET rating = $1, updated_at = NOW() WHERE id = $2`,
      [newRating, restaurant.id]
    );

    await client.query("COMMIT");

    reviewsGlobal.zeelemaReviewsCache?.delete(restaurantSlug);
    invalidateRestaurantCache(restaurantSlug);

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
          createdAt: row.created_at,
        },
        newRating,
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
