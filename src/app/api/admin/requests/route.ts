import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getPool, query } from "@/lib/db";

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
    (type !== "subscription" && type !== "promotion") ||
    (action !== "approve" && action !== "reject")
  ) {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  if (type === "subscription") {
    const nextStatus = action === "approve" ? "approved" : "rejected";
    try {
      const result = await query(
        `UPDATE subscription_requests SET status = $1 WHERE id = $2 RETURNING id`,
        [nextStatus, id]
      );
      if (result.rowCount === 0) {
        return NextResponse.json({ error: "Request not found." }, { status: 404 });
      }
      return NextResponse.json({ ok: true, status: nextStatus });
    } catch {
      return NextResponse.json(
        { error: "Could not update subscription request." },
        { status: 500 }
      );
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
      return NextResponse.json({ error: "Request not found." }, { status: 404 });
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
