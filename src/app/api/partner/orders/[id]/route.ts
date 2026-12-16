import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";

const ALLOWED_STATUSES = new Set([
  "pending",
  "accepted",
  "preparing",
  "out_for_delivery",
  "delivered",
  "cancelled",
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: { status?: unknown; isSaved?: unknown };
  try {
    body = (await request.json()) as { status?: unknown; isSaved?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const updates: string[] = [];
  const params: unknown[] = [];

  if (body.status !== undefined) {
    const nextStatus = typeof body.status === "string" ? body.status.trim() : "";
    if (!ALLOWED_STATUSES.has(nextStatus)) {
      return NextResponse.json({ error: "Invalid order status." }, { status: 400 });
    }
    params.push(nextStatus);
    updates.push(`status = $${params.length}`);
  }

  if (typeof body.isSaved === "boolean") {
    params.push(body.isSaved);
    updates.push(`is_saved = $${params.length}`);
  }

  if (updates.length === 0) {
    return NextResponse.json(
      { error: "Nothing to update." },
      { status: 400 }
    );
  }

  params.push(id, session.restaurantId);
  const idIdx = params.length - 1;
  const restIdx = params.length;

  try {
    const result = await query<{ id: string; status: string; is_saved: boolean }>(
      `UPDATE orders
       SET ${updates.join(", ")}, updated_at = NOW()
       WHERE id = $${idIdx} AND restaurant_id = $${restIdx}
       RETURNING id, status, is_saved`,
      params
    );

    if (result.rowCount === 0) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const row = result.rows[0];
    return NextResponse.json({
      ok: true,
      id: row.id,
      status: row.status,
      isSaved: row.is_saved,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not update order." },
      { status: 500 }
    );
  }
}
