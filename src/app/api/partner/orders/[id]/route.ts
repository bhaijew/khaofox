import { after, NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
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
    return `✅ Assalam-o-Alaikum ${customerName}! *${restaurantName}* has accepted your Chaskbox order *${orderCode}*.`;
  }
  if (status === "preparing") {
    return `👨‍🍳 Good news ${customerName}! *${restaurantName}* is now freshly preparing your order *${orderCode}*.`;
  }
  if (status === "out_for_delivery") {
    return `🛵 Your Chaskbox order *${orderCode}* from *${restaurantName}* is *Out for Delivery*! Please keep cash ready.`;
  }
  if (status === "delivered") {
    return `🍽️ Your Chaskbox order *${orderCode}* from *${restaurantName}* has been delivered. Enjoy your meal!`;
  }
  if (status === "cancelled") {
    return [
      `Assalam-o-Alaikum ${customerName},`,
      `Your Chaskbox order *${orderCode}* from *${restaurantName}* was cancelled.`,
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
      customer_id: string | null;
      customer_name: string;
      customer_phone: string;
      status: string;
      is_saved: boolean;
      cancel_reason: string | null;
    }>(
      `UPDATE orders
       SET ${updates.join(", ")}, updated_at = NOW()
       WHERE id = $${idIdx} AND restaurant_id = $${restIdx}
       RETURNING id, order_code, customer_id, customer_name, customer_phone, status, is_saved, cancel_reason`,
      params
    );

    if (result.rowCount === 0) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const row = result.rows[0];

    // If order is cancelled, track activity & enforce 3-cancel automatic temporary block
    let autoBlockInfo: {
      autoBlocked: boolean;
      cancelledCount: number;
      blockedUntil?: string;
    } | null = null;
    if (nextStatus === "cancelled") {
      autoBlockInfo = await handleOrderCancellationCompliance({
        customerId: row.customer_id,
        orderCode: row.order_code,
        restaurantName: session.restaurantName,
        cancelReason: row.cancel_reason,
      });
    }

    // Send live PWA Push Notification + WhatsApp status update to customer in background!
    if (nextStatus && nextStatus !== "pending") {
      const baseWaMsg = buildStatusWhatsAppMessage({
        customerName: row.customer_name,
        orderCode: row.order_code,
        restaurantName: session.restaurantName,
        status: nextStatus,
        cancelReason: row.cancel_reason,
      });
      const waMsg =
        baseWaMsg && autoBlockInfo?.autoBlocked
          ? `${baseWaMsg}\n\n⚠️ *Account Notice:* Due to ${autoBlockInfo.cancelledCount} cancelled orders, your Chaskbox ordering access has been temporarily paused for 48 hours.`
          : baseWaMsg;

      after(async () => {
        const jobs: Promise<void>[] = [
          sendOrderStatusPush({
            orderCode: row.order_code,
            customerPhone: row.customer_phone,
            restaurantName: session.restaurantName,
            status: nextStatus,
            cancelReason: row.cancel_reason,
          }).catch(() => {}),
        ];
        if (waMsg && row.customer_phone) {
          jobs.push(
            sendWhatsAppMessage(row.customer_phone, waMsg).catch((err) => {
              console.error("[WhatsApp] Status notification failed:", err);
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
