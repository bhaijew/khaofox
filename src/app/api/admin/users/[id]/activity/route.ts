import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { query } from "@/lib/db";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AdminUserActivityItem {
  id: string;
  eventType: string;
  restaurantName: string | null;
  path: string | null;
  summary: string;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface AdminUserOrderSummary {
  id: string;
  orderCode: string;
  restaurantName: string;
  totalPkr: number;
  status: string;
  cancelReason: string | null;
  createdAt: string;
  itemsSummary: string;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  try {
    const [userRes, activitiesRes, ordersRes] = await Promise.all([
      query<{
        id: string;
        name: string;
        phone: string;
        email: string;
        default_address: string | null;
        is_blocked: boolean;
        temp_blocked_until: string | null;
        block_reason: string | null;
        last_seen_at: string | null;
        is_online: boolean;
        created_at: string;
        cancelled_30d: number;
        total_cancelled: number;
      }>(
        `SELECT
          c.id,
          c.name,
          c.phone,
          c.email,
          c.default_address,
          COALESCE(c.is_blocked, FALSE) AS is_blocked,
          c.temp_blocked_until::text AS temp_blocked_until,
          c.block_reason,
          c.last_seen_at::text AS last_seen_at,
          (c.last_seen_at IS NOT NULL AND c.last_seen_at >= NOW() - INTERVAL '90 seconds') AS is_online,
          c.created_at::text AS created_at,
          (SELECT COUNT(*)::int FROM orders o WHERE o.customer_id = c.id AND o.status = 'cancelled' AND o.created_at >= NOW() - INTERVAL '30 days') AS cancelled_30d,
          (SELECT COUNT(*)::int FROM orders o WHERE o.customer_id = c.id AND o.status = 'cancelled') AS total_cancelled
        FROM customers c
        WHERE c.id = $1
        LIMIT 1`,
        [id]
      ),
      query<{
        id: string;
        event_type: string;
        restaurant_name: string | null;
        path: string | null;
        summary: string;
        meta: Record<string, unknown> | null;
        created_at: string;
      }>(
        `SELECT id, event_type, restaurant_name, path, summary, meta, created_at::text AS created_at
         FROM customer_activities
         WHERE customer_id = $1
         ORDER BY created_at DESC
         LIMIT 100`,
        [id]
      ),
      query<{
        id: string;
        order_code: string;
        restaurant_name: string;
        total_pkr: number;
        status: string;
        cancel_reason: string | null;
        created_at: string;
        items_summary: string;
      }>(
        `SELECT
          o.id,
          o.order_code,
          r.name AS restaurant_name,
          o.total_pkr,
          o.status,
          o.cancel_reason,
          o.created_at::text AS created_at,
          COALESCE(
            (SELECT STRING_AGG(oi.quantity::text || 'x ' || oi.item_name, ', ')
             FROM order_items oi WHERE oi.order_id = o.id),
            ''
          ) AS items_summary
        FROM orders o
        INNER JOIN restaurants r ON r.id = o.restaurant_id
        WHERE o.customer_id = $1
        ORDER BY o.created_at DESC
        LIMIT 30`,
        [id]
      ),
    ]);

    const userRow = userRes.rows[0];
    if (!userRow) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const isTempBlocked = Boolean(
      userRow.temp_blocked_until &&
        new Date(userRow.temp_blocked_until).getTime() > Date.now()
    );

    return NextResponse.json(
      {
        user: {
          id: userRow.id,
          name: userRow.name,
          phone: userRow.phone,
          email: userRow.email,
          defaultAddress: userRow.default_address,
          isBlocked: Boolean(userRow.is_blocked),
          isTempBlocked,
          tempBlockedUntil: isTempBlocked ? userRow.temp_blocked_until : null,
          blockReason: userRow.block_reason,
          lastSeenAt: userRow.last_seen_at,
          isOnline: Boolean(userRow.is_online),
          createdAt: userRow.created_at,
          cancelled30d: userRow.cancelled_30d ?? 0,
          totalCancelled: userRow.total_cancelled ?? 0,
        },
        activities: activitiesRes.rows.map((a) => ({
          id: a.id,
          eventType: a.event_type,
          restaurantName: a.restaurant_name,
          path: a.path,
          summary: a.summary,
          meta: a.meta ?? {},
          createdAt: a.created_at,
        })),
        orders: ordersRes.rows.map((o) => ({
          id: o.id,
          orderCode: o.order_code,
          restaurantName: o.restaurant_name,
          totalPkr: o.total_pkr,
          status: o.status,
          cancelReason: o.cancel_reason,
          createdAt: o.created_at,
          itemsSummary: o.items_summary,
        })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not load user activity." },
      { status: 500 }
    );
  }
}
