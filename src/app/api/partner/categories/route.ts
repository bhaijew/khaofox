import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";

export interface PartnerCategory {
  id: string;
  name: string;
  createdAt: string;
}

export async function GET() {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await query<{
      id: string;
      name: string;
      created_at: string;
    }>(
      `SELECT id, name, created_at::text AS created_at
       FROM restaurant_categories
       WHERE restaurant_id = $1
       ORDER BY name ASC`,
      [session.restaurantId]
    );

    return NextResponse.json({
      categories: result.rows.map((r) => ({
        id: r.id,
        name: r.name,
        createdAt: r.created_at,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load categories." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { name?: unknown };
  try {
    body = (await request.json()) as { name?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 2 || name.length > 60) {
    return NextResponse.json(
      { error: "Category name must be between 2 and 60 characters." },
      { status: 400 }
    );
  }

  try {
    const result = await query<{
      id: string;
      name: string;
      created_at: string;
    }>(
      `INSERT INTO restaurant_categories (restaurant_id, name)
       VALUES ($1, $2)
       ON CONFLICT (restaurant_id, name) DO UPDATE SET name = EXCLUDED.name
       RETURNING id, name, created_at::text AS created_at`,
      [session.restaurantId, name]
    );

    const row = result.rows[0];
    return NextResponse.json(
      {
        category: {
          id: row.id,
          name: row.name,
          createdAt: row.created_at,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not save category." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid category ID." }, { status: 400 });
  }

  try {
    await query(
      `DELETE FROM restaurant_categories
       WHERE id = $1 AND restaurant_id = $2`,
      [id, session.restaurantId]
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Could not delete category." },
      { status: 500 }
    );
  }
}
