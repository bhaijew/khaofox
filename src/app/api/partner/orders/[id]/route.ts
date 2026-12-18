import { after, NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { sendWhatsAppMessage } from "@/lib/whatsapp";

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
  let body: { status?: unknown; isSaved?: unknown; cancelReason?: unknown };
  try {
    body = (await request.json()) as {
      status?: unknown;
      isSaved?: unknown;
      cancelReason?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const updates: string[] = [];
  const params: unknown[] = [];
  let nextStatus = "";
  let cleanCancelReason: string | null = null;

  if (body.status !== undefined) {
    nextStatus = typeof body.status === "string" ? body.status.trim() : "";
    if (!ALLOWED_STATUSES.has(nextStatus)) {
      return NextResponse.json({ error: "Invalid order status." }, { status: 400 });
    }
    params.push(nextStatus);
    updates.push(`status = $${params.length}`);

    if (nextStatus === "cancelled") {
      cleanCancelReason =
        typeof body.cancelReason === "string" && body.cancelReason.trim().length > 0
          ? body.cancelReason.trim().slice(0, 200)
          : null;
      params.push(cleanCancelReason);
      updates.push(`cancel_reason = $${params.length}`);
    } else {
      updates.push(`cancel_reason = NULL`);
    }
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
    const result = await query<{
      id: string;
      order_code: string;
      customer_name: string;
      customer_phone: string;
      status: string;
      is_saved: boolean;
      cancel_reason: string | null;
    }>(
      `UPDATE orders
       SET ${updates.join(", ")}, updated_at = NOW()
       WHERE id = $${idIdx} AND restaurant_id = $${restIdx}
       RETURNING id, order_code, customer_name, customer_phone, status, is_saved, cancel_reason`,
      params
    );

    if (result.rowCount === 0) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const row = result.rows[0];

    // Notify customer via WhatsApp if the restaurant cancelled the order
    if (nextStatus === "cancelled" && row.customer_phone) {
      const msg = [
        `Assalam-o-Alaikum ${row.customer_name},`,
        `Your Khaofox order *${row.order_code}* from *${session.restaurantName}* was cancelled.`,
        ...(row.cancel_reason ? [`*Reason:* ${row.cancel_reason}`] : []),
        ``,
        `We apologize for the inconvenience.`,
      ].join("\n");

      after(async () => {
        await sendWhatsAppMessage(row.customer_phone, msg).catch((err) => {
          console.error("[WhatsApp] Cancel notification failed:", err);
        });
      });
    }

    return NextResponse.json({
      ok: true,
      id: row.id,
      status: row.status,
      isSaved: row.is_saved,
      cancelReason: row.cancel_reason,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not update order." },
      { status: 500 }
    );
  }
}
