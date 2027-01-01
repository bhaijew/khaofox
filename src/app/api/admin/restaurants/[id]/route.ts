import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { query } from "@/lib/db";
import { invalidateRestaurantCache } from "@/lib/restaurants";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: {
    isActive?: unknown;
    sponsorDays?: unknown;
    onlinePaymentAllowed?: unknown;
    dineInDealDays?: unknown;
  };
  try {
    body = (await request.json()) as {
      isActive?: unknown;
      sponsorDays?: unknown;
      onlinePaymentAllowed?: unknown;
      dineInDealDays?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    if (typeof body.dineInDealDays === "number") {
      if (body.dineInDealDays === 0) {
        await query(
          `UPDATE restaurants
           SET dine_in_deal_enabled = FALSE, dine_in_deal_expires_at = NULL, updated_at = NOW()
           WHERE id = $1`,
          [id]
        );
        invalidateRestaurantCache();
        return NextResponse.json({ ok: true, id, dineInDealActive: false });
      }
      if (body.dineInDealDays === 3) {
        const res = await query<{ dine_in_deal_expires_at: string }>(
          `UPDATE restaurants
           SET dine_in_deal_enabled = TRUE,
               dine_in_deal_title = COALESCE(NULLIF(TRIM(dine_in_deal_title), ''), 'Dine-In Only: All Large Pizzas Rs. 1,000'),
               dine_in_deal_expires_at = NOW() + INTERVAL '3 days',
               updated_at = NOW()
           WHERE id = $1
           RETURNING dine_in_deal_expires_at::text AS dine_in_deal_expires_at`,
          [id]
        );
        invalidateRestaurantCache();
        return NextResponse.json({
          ok: true,
          id,
          dineInDealActive: true,
          dineInDealExpiresAt: res.rows[0]?.dine_in_deal_expires_at ?? null,
        });
      }
    }

    if (typeof body.onlinePaymentAllowed === "boolean") {
      const result = await query(
        `UPDATE restaurants
         SET online_payment_allowed = $1,
             online_payment_enabled = CASE WHEN $1 = FALSE THEN FALSE ELSE online_payment_enabled END,
             updated_at = NOW()
         WHERE id = $2
         RETURNING id`,
        [body.onlinePaymentAllowed, id]
      );
      if (result.rowCount === 0) {
        return NextResponse.json(
          { error: "Restaurant not found." },
          { status: 404 }
        );
      }
      invalidateRestaurantCache();
      return NextResponse.json({
        ok: true,
        id,
        onlinePaymentAllowed: body.onlinePaymentAllowed,
      });
    }
    if (typeof body.isActive === "boolean") {
      const result = await query(
        `UPDATE restaurants
         SET is_active = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id`,
        [body.isActive, id]
      );
      if (result.rowCount === 0) {
        return NextResponse.json(
          { error: "Restaurant not found." },
          { status: 404 }
        );
      }
      invalidateRestaurantCache();
      return NextResponse.json({ ok: true, id, isActive: body.isActive });
    }

    if (typeof body.sponsorDays === "number") {
      if (body.sponsorDays === 0) {
        await query(
          `UPDATE restaurants
           SET is_sponsored = FALSE, sponsor_expires_at = NULL, updated_at = NOW()
           WHERE id = $1`,
          [id]
        );
        invalidateRestaurantCache();
        return NextResponse.json({ ok: true, id, isSponsored: false });
      }

      if (body.sponsorDays === 3 || body.sponsorDays === 6) {
        await query(
          `UPDATE restaurants
           SET is_sponsored = TRUE,
               sponsor_expires_at = NOW() + make_interval(days => $1),
               updated_at = NOW()
           WHERE id = $2`,
          [body.sponsorDays, id]
        );
        invalidateRestaurantCache();
        return NextResponse.json({
          ok: true,
          id,
          isSponsored: true,
          sponsorDays: body.sponsorDays,
        });
      }
    }

    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: "Could not update restaurant." },
      { status: 500 }
    );
  }
}
