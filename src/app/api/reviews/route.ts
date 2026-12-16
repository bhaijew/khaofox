import { NextResponse } from "next/server";
import { getPool, query } from "@/lib/db";

export interface RestaurantReview {
  id: string;
  customerName: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug")?.trim().toLowerCase() ?? "";

  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return NextResponse.json({ reviews: [] });
  }

  try {
    const result = await query<{
      id: string;
      customer_name: string;
      rating: number;
      comment: string | null;
      created_at: string;
    }>(
      `SELECT rv.id, rv.customer_name, rv.rating, rv.comment, rv.created_at::text AS created_at
       FROM reviews rv
       INNER JOIN restaurants r ON r.id = rv.restaurant_id
       WHERE r.slug = $1 AND r.is_active = TRUE
       ORDER BY rv.created_at DESC
       LIMIT 30`,
      [slug]
    );

    return NextResponse.json({
      reviews: result.rows.map((r) => ({
        id: r.id,
        customerName: r.customer_name,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.created_at,
      })),
    });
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

    const row = insertRes.rows[0];
    return NextResponse.json(
      {
        review: {
          id: row.id,
          customerName: row.customer_name,
          rating: row.rating,
          comment: row.comment,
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
