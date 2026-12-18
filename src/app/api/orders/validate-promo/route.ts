import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { query } from "@/lib/db";
import { getRestaurantBySlug } from "@/lib/restaurants";

export async function POST(request: Request) {
  let body: {
    restaurantSlug?: unknown;
    code?: unknown;
    subtotalPkr?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const restaurantSlug =
    typeof body.restaurantSlug === "string" ? body.restaurantSlug.trim() : "";
  const code =
    typeof body.code === "string"
      ? body.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "")
      : "";
  const subtotalPkr =
    typeof body.subtotalPkr === "number" ? Math.max(0, Math.round(body.subtotalPkr)) : 0;

  if (!restaurantSlug || !code) {
    return NextResponse.json(
      { error: "Please enter a promo code." },
      { status: 400 }
    );
  }

  const restaurant = await getRestaurantBySlug(restaurantSlug);
  if (!restaurant) {
    return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
  }

  const customerSession = await getCustomerSession();
  const result = await query<{
    code: string;
    discount_type: "flat" | "percent";
    discount_value: number;
    min_order_pkr: number;
  }>(
    `SELECT code, discount_type, discount_value, min_order_pkr
     FROM promo_codes
     WHERE (restaurant_id = $1 OR restaurant_id IS NULL)
       AND code = $2
       AND is_active = TRUE
       AND (expires_at IS NULL OR expires_at > NOW())
       AND (max_uses IS NULL OR uses_count < max_uses)
       AND (owner_customer_id IS NULL OR owner_customer_id = $3)
     ORDER BY restaurant_id NULLS LAST
     LIMIT 1`,
    [restaurant.id, code, customerSession?.customerId ?? null]
  );

  const promo = result.rows[0];
  if (!promo) {
    return NextResponse.json(
      { error: "Invalid or expired promo code." },
      { status: 404 }
    );
  }

  if (subtotalPkr < promo.min_order_pkr) {
    return NextResponse.json(
      {
        error: `Minimum order of Rs. ${promo.min_order_pkr.toLocaleString()} required for ${promo.code}.`,
      },
      { status: 400 }
    );
  }

  const discountPkr =
    promo.discount_type === "percent"
      ? Math.min(subtotalPkr, Math.round((subtotalPkr * promo.discount_value) / 100))
      : Math.min(subtotalPkr, promo.discount_value);

  return NextResponse.json({
    valid: true,
    code: promo.code,
    discountType: promo.discount_type,
    discountValue: promo.discount_value,
    discountPkr,
  });
}
