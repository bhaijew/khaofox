import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getPool, query } from "@/lib/db";
import { invalidateRestaurantCache } from "@/lib/restaurants";

export async function PATCH(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { type?: unknown; id?: unknown; action?: unknown };
  try {
    body = (await request.json()) as {
      type?: unknown;
      id?: unknown;
      action?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const type = body.type;
  const id = typeof body.id === "string" ? body.id : "";
  const action = body.action;

  if (
    !id ||
    (type !== "subscription" && type !== "promotion" && type !== "deletion") ||
    (action !== "approve" && action !== "reject")
  ) {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  if (type === "subscription") {
    const nextStatus = action === "approve" ? "approved" : "rejected";
    try {
      const result = await query(
        `UPDATE subscription_requests SET status = $1 WHERE id = $2 RETURNING id`,
        [nextStatus, id]
      );
      if (result.rowCount === 0) {
        return NextResponse.json(
          { error: "Request not found." },
          { status: 404 }
        );
      }
      return NextResponse.json({ ok: true, status: nextStatus });
    } catch {
      return NextResponse.json(
        { error: "Could not update subscription request." },
        { status: 500 }
      );
    }
  }

  if (type === "deletion") {
    if (action === "reject") {
      try {
        const res = await query(
          `UPDATE deletion_requests
           SET status = 'rejected', resolved_at = NOW()
           WHERE id = $1 AND status = 'pending'
           RETURNING id`,
          [id]
        );
        if (res.rowCount === 0) {
          return NextResponse.json(
            { error: "Deletion request not found or already resolved." },
            { status: 404 }
          );
        }
        return NextResponse.json({ ok: true, status: "rejected" });
      } catch {
        return NextResponse.json(
          { error: "Could not reject deletion request." },
          { status: 500 }
        );
      }
    }

    // Approve deletion: permanently delete restaurant & its orders/data inside a transaction
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const reqRes = await client.query<{
        restaurant_id: string;
        slug: string;
      }>(
        `SELECT d.restaurant_id, r.slug
         FROM deletion_requests d
         INNER JOIN restaurants r ON r.id = d.restaurant_id
         WHERE d.id = $1 AND d.status = 'pending'
         LIMIT 1`,
        [id]
      );

      const target = reqRes.rows[0];
      if (!target) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Deletion request not found or already resolved." },
          { status: 404 }
        );
      }

      // orders.restaurant_id has ON DELETE RESTRICT, so remove its orders first (order_items cascade)
      await client.query(`DELETE FROM orders WHERE restaurant_id = $1`, [
        target.restaurant_id,
      ]);

      // Cascades restaurant_users, menu_items, categories, promo_codes, reviews, requests
      await client.query(`DELETE FROM restaurants WHERE id = $1`, [
        target.restaurant_id,
      ]);

      await client.query("COMMIT");
      invalidateRestaurantCache(target.slug);

      return NextResponse.json({
        ok: true,
        status: "approved",
        deletedRestaurantId: target.restaurant_id,
      });
    } catch {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Could not delete restaurant." },
        { status: 500 }
      );
    } finally {
      client.release();
    }
  }

  // Promotion approval: activate sponsor ad on the restaurant in a transaction
  const nextStatus = action === "approve" ? "active" : "rejected";
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const promoRes = await client.query<{
      restaurant_id: string;
      days: number;
    }>(
      `UPDATE promotion_requests
       SET status = $1
       WHERE id = $2
       RETURNING restaurant_id, days`,
      [nextStatus, id]
    );

    if (promoRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Request not found." },
        { status: 404 }
      );
    }

    if (action === "approve") {
      const { restaurant_id: restaurantId, days } = promoRes.rows[0];
      await client.query(
        `UPDATE restaurants
         SET is_sponsored = TRUE,
             sponsor_expires_at = NOW() + make_interval(days => $1),
             updated_at = NOW()
         WHERE id = $2`,
        [days, restaurantId]
      );
    }

    await client.query("COMMIT");
    invalidateRestaurantCache();
    return NextResponse.json({ ok: true, status: nextStatus });
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Could not update promotion request." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
