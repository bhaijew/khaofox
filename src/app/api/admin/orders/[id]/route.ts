import { after, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { handleOrderCancellationCompliance } from "@/lib/customer-activity";
import { query } from "@/lib/db";
import { sendOrderStatusPush } from "@/lib/push";
import { sendWhatsAppMessage } from "@/lib/whatsapp";

const ALLOWED_STATUSES = new Set([
  "pending",
  "accepted",
  "preparing",
  "out_for_delivery",
  "delivered",
  "cancelled",
]);

function buildStatusWhatsAppMessage(params: {
  customerName: string;
  orderCode: string;
  restaurantName: string;
  status: string;
  cancelReason: string | null;
}): string | null {
  const { customerName, orderCode, restaurantName, status, cancelReason } = params;
  if (status === "accepted") {
    return `✅ Assalam-o-Alaikum ${customerName}! *${restaurantName}* has accepted your Khaofox order *${orderCode}*.`;
  }
  if (status === "delivered") {
    return `🍽️ Your Khaofox order *${orderCode}* from *${restaurantName}* has been delivered. Enjoy your meal!`;
  }
  if (status === "cancelled") {
    return [
      `Assalam-o-Alaikum ${customerName},`,
      `Your Khaofox order *${orderCode}* from *${restaurantName}* was cancelled.`,
      ...(cancelReason ? [`*Reason:* ${cancelReason}`] : []),
      ``,
      `We apologize for the inconvenience.`,
    ].join("\n");
  }
  return null;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: { status?: unknown; cancelReason?: unknown };
  try {
    body = (await request.json()) as { status?: unknown; cancelReason?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const nextStatus = typeof body.status === "string" ? body.status.trim() : "";
  if (!ALLOWED_STATUSES.has(nextStatus)) {
    return NextResponse.json(
      { error: "Please provide a valid order status." },
      { status: 400 }
    );
  }

  const cancelReason =
    nextStatus === "cancelled" && typeof body.cancelReason === "string"
      ? body.cancelReason.trim().slice(0, 220) || "Cancelled by Admin"
      : null;

  try {
    const result = await query<{
      id: string;
      customer_id: string | null;
      order_code: string;
      customer_name: string;
      customer_phone: string;
      status: string;
      cancel_reason: string | null;
      restaurant_name: string;
    }>(
      `UPDATE orders o
       SET status = $2,
           cancel_reason = CASE WHEN $2 = 'cancelled' THEN COALESCE($3, o.cancel_reason) ELSE o.cancel_reason END,
           updated_at = NOW()
       FROM restaurants r
       WHERE o.id = $1 AND r.id = o.restaurant_id
       RETURNING o.id, o.customer_id, o.order_code, o.customer_name, o.customer_phone,
                 o.status, o.cancel_reason, r.name AS restaurant_name`,
      [id, nextStatus, cancelReason]
    );

    const row = result.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    let autoBlockInfo: { autoBlocked: boolean; cancelledCount: number } | null = null;
    if (nextStatus === "cancelled") {
      autoBlockInfo = await handleOrderCancellationCompliance({
        customerId: row.customer_id,
        orderCode: row.order_code,
        restaurantName: row.restaurant_name,
        cancelReason: row.cancel_reason,
      });
    }

    if (nextStatus !== "pending") {
      const baseWaMsg = buildStatusWhatsAppMessage({
        customerName: row.customer_name,
        orderCode: row.order_code,
        restaurantName: row.restaurant_name,
        status: nextStatus,
        cancelReason: row.cancel_reason,
      });
      const waMsg =
        baseWaMsg && autoBlockInfo?.autoBlocked
          ? `${baseWaMsg}\n\n⚠️ *Account Notice:* Due to ${autoBlockInfo.cancelledCount} cancelled orders, your Khaofox ordering access has been temporarily paused for 48 hours.`
          : baseWaMsg;

      after(async () => {
        const jobs: Promise<void>[] = [
          sendOrderStatusPush({
            orderCode: row.order_code,
            customerPhone: row.customer_phone,
            restaurantName: row.restaurant_name,
            status: nextStatus,
            cancelReason: row.cancel_reason,
          }).catch(() => {}),
        ];
        if (waMsg && row.customer_phone) {
          jobs.push(
            sendWhatsAppMessage(row.customer_phone, waMsg).catch((err) => {
              console.error("[WhatsApp] Admin status notification failed:", err);
            })
          );
        }
        await Promise.allSettled(jobs);
      });
    }

    return NextResponse.json({
      ok: true,
      id: row.id,
      status: row.status,
      cancelReason: row.cancel_reason,
    });
  } catch (err) {
    console.error("Admin order status update error:", err);
    return NextResponse.json(
      { error: "Could not update order status." },
      { status: 500 }
    );
  }
}
