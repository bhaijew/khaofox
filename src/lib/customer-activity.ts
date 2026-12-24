import { query } from "@/lib/db";

export type CustomerActivityType =
  | "visit"
  | "login"
  | "cart_add"
  | "order_placed"
  | "order_cancelled"
  | "auto_blocked"
  | "admin_unblocked";

export const TEMP_BLOCK_CANCEL_THRESHOLD = 3;
export const TEMP_BLOCK_HOURS = 48;

export async function logCustomerActivity(params: {
  customerId: string;
  eventType: CustomerActivityType;
  restaurantName?: string | null;
  path?: string | null;
  summary: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  const { customerId, eventType, restaurantName, path, summary, meta } = params;
  if (!customerId || !summary.trim()) return;

  try {
    // Deduplicate identical 'visit' events on the same path within 10 minutes
    if (eventType === "visit" && path) {
      const recent = await query<{ id: string }>(
        `SELECT id FROM customer_activities
         WHERE customer_id = $1
           AND event_type = 'visit'
           AND path = $2
           AND created_at >= NOW() - INTERVAL '10 minutes'
         LIMIT 1`,
        [customerId, path.slice(0, 255)]
      );
      if (recent.rows.length > 0) return;
    }

    await query(
      `INSERT INTO customer_activities (customer_id, event_type, restaurant_name, path, summary, meta)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        customerId,
        eventType,
        restaurantName ? restaurantName.slice(0, 120) : null,
        path ? path.slice(0, 255) : null,
        summary.trim().slice(0, 500),
        JSON.stringify(meta ?? {}),
      ]
    );
  } catch (err) {
    console.error("[CustomerActivity] Log failed:", err);
  }
}

/**
 * Checks if a customer has reached 3+ cancelled orders in the last 30 days.
 * If so, applies an automatic 48-hour temporary block on ordering.
 */
export async function handleOrderCancellationCompliance(params: {
  customerId: string | null;
  orderCode: string;
  restaurantName: string;
  cancelReason: string | null;
}): Promise<{ autoBlocked: boolean; cancelledCount: number; blockedUntil?: string }> {
  const { customerId, orderCode, restaurantName, cancelReason } = params;
  if (!customerId) {
    return { autoBlocked: false, cancelledCount: 0 };
  }

  await logCustomerActivity({
    customerId,
    eventType: "order_cancelled",
    restaurantName,
    summary: `Order ${orderCode} at ${restaurantName} was cancelled${
      cancelReason ? ` (${cancelReason})` : ""
    }`,
    meta: { orderCode, cancelReason },
  });

  try {
    const countRes = await query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM orders
       WHERE customer_id = $1
         AND status = 'cancelled'
         AND created_at >= NOW() - INTERVAL '30 days'`,
      [customerId]
    );
    const cancelledCount = countRes.rows[0]?.cnt ?? 0;

    if (cancelledCount >= TEMP_BLOCK_CANCEL_THRESHOLD) {
      const reason = `Automatic temporary block (${TEMP_BLOCK_HOURS}h): ${cancelledCount} cancelled orders in last 30 days.`;
      const upd = await query<{ temp_blocked_until: string }>(
        `UPDATE customers
         SET temp_blocked_until = GREATEST(
               COALESCE(temp_blocked_until, NOW()),
               NOW() + INTERVAL '${TEMP_BLOCK_HOURS} hours'
             ),
             block_reason = $2
         WHERE id = $1
         RETURNING temp_blocked_until::text AS temp_blocked_until`,
        [customerId, reason]
      );
      const blockedUntil = upd.rows[0]?.temp_blocked_until;

      await logCustomerActivity({
        customerId,
        eventType: "auto_blocked",
        restaurantName,
        summary: `System applied ${TEMP_BLOCK_HOURS}-hour temporary block after ${cancelledCount} cancelled orders (latest: ${orderCode}).`,
        meta: { cancelledCount, blockedUntil, orderCode },
      });

      return { autoBlocked: true, cancelledCount, blockedUntil };
    }

    return { autoBlocked: false, cancelledCount };
  } catch (err) {
    console.error("[CustomerActivity] Auto-block check failed:", err);
    return { autoBlocked: false, cancelledCount: 0 };
  }
}
