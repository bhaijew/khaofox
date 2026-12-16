import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";

export interface PartnerCoupon {
  id: string;
  code: string;
  discountType: "flat" | "percent";
  discountValue: number;
  minOrderPkr: number;
  isActive: boolean;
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
      code: string;
      discount_type: "flat" | "percent";
      discount_value: number;
      min_order_pkr: number;
      is_active: boolean;
      created_at: string;
    }>(
      `SELECT id, code, discount_type, discount_value, min_order_pkr, is_active, created_at::text AS created_at
       FROM promo_codes
       WHERE restaurant_id = $1
       ORDER BY created_at DESC`,
      [session.restaurantId]
    );

    return NextResponse.json({
      coupons: result.rows.map((r) => ({
        id: r.id,
        code: r.code,
        discountType: r.discount_type,
        discountValue: r.discount_value,
        minOrderPkr: r.min_order_pkr,
        isActive: r.is_active,
        createdAt: r.created_at,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load coupons." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    code?: unknown;
    discountType?: unknown;
    discountValue?: unknown;
    minOrderPkr?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const code =
    typeof body.code === "string"
      ? body.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "")
      : "";
  const discountType =
    body.discountType === "percent" ? "percent" : "flat";
  const discountValue =
    typeof body.discountValue === "number" ? Math.round(body.discountValue) : 0;
  const minOrderPkr =
    typeof body.minOrderPkr === "number" && Number.isFinite(body.minOrderPkr)
      ? Math.max(0, Math.round(body.minOrderPkr))
      : 0;

  if (
    code.length < 3 ||
    code.length > 32 ||
    discountValue <= 0 ||
    (discountType === "percent" && discountValue > 80) ||
    (discountType === "flat" && discountValue > 10000)
  ) {
    return NextResponse.json(
      { error: "Enter a valid code (3-32 chars) and discount value." },
      { status: 400 }
    );
  }

  try {
    const result = await query<{
      id: string;
      code: string;
      discount_type: "flat" | "percent";
      discount_value: number;
      min_order_pkr: number;
      is_active: boolean;
      created_at: string;
    }>(
      `INSERT INTO promo_codes (restaurant_id, code, discount_type, discount_value, min_order_pkr)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (restaurant_id, code) DO UPDATE
         SET discount_type = EXCLUDED.discount_type,
             discount_value = EXCLUDED.discount_value,
             min_order_pkr = EXCLUDED.min_order_pkr,
             is_active = TRUE
       RETURNING id, code, discount_type, discount_value, min_order_pkr, is_active, created_at::text AS created_at`,
      [session.restaurantId, code, discountType, discountValue, minOrderPkr]
    );

    const r = result.rows[0];
    return NextResponse.json(
      {
        coupon: {
          id: r.id,
          code: r.code,
          discountType: r.discount_type,
          discountValue: r.discount_value,
          minOrderPkr: r.min_order_pkr,
          isActive: r.is_active,
          createdAt: r.created_at,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not save coupon." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { id?: unknown; isActive?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (typeof body.id !== "string" || typeof body.isActive !== "boolean") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  await query(
    `UPDATE promo_codes SET is_active = $1 WHERE id = $2 AND restaurant_id = $3`,
    [body.isActive, body.id, session.restaurantId]
  );

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid coupon ID." }, { status: 400 });
  }

  await query(
    `DELETE FROM promo_codes WHERE id = $1 AND restaurant_id = $2`,
    [id, session.restaurantId]
  );

  return NextResponse.json({ ok: true });
}
