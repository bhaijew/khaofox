import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";

export interface PartnerAnalyticsData {
  range: "today" | "week" | "month";
  totalSalesPkr: number;
  totalOrders: number;
  deliveredCount: number;
  cancelledCount: number;
  pendingCount: number;
  avgOrderValuePkr: number;
  topDishes: Array<{
    itemName: string;
    totalQty: number;
    totalRevenuePkr: number;
  }>;
}

export async function GET(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawRange = searchParams.get("range");
  const range: "today" | "week" | "month" =
    rawRange === "week" || rawRange === "month" ? rawRange : "today";

  const intervalSql =
    range === "today"
      ? "INTERVAL '24 hours'"
      : range === "week"
      ? "INTERVAL '7 days'"
      : "INTERVAL '30 days'";

  try {
    const [kpiRes, topRes] = await Promise.all([
      query<{
        total_sales_pkr: number;
        total_orders: number;
        delivered_count: number;
        cancelled_count: number;
        pending_count: number;
      }>(
        `SELECT
          COALESCE(SUM(CASE WHEN status <> 'cancelled' THEN total_pkr ELSE 0 END), 0)::int AS total_sales_pkr,
          COUNT(*)::int AS total_orders,
          COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered_count,
          COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_count,
          COUNT(*) FILTER (WHERE status IN ('pending', 'accepted', 'preparing', 'out_for_delivery'))::int AS pending_count
         FROM orders
         WHERE restaurant_id = $1
           AND created_at >= NOW() - ${intervalSql}`,
        [session.restaurantId]
      ),
      query<{
        item_name: string;
        total_qty: number;
        total_revenue_pkr: number;
      }>(
        `SELECT
          SPLIT_PART(oi.item_name, ' (', 1) AS item_name,
          SUM(oi.quantity)::int AS total_qty,
          SUM(oi.unit_price_pkr * oi.quantity)::int AS total_revenue_pkr
         FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id
         WHERE o.restaurant_id = $1
           AND o.status <> 'cancelled'
           AND o.created_at >= NOW() - ${intervalSql}
         GROUP BY SPLIT_PART(oi.item_name, ' (', 1)
         ORDER BY total_qty DESC, total_revenue_pkr DESC
         LIMIT 5`,
        [session.restaurantId]
      ),
    ]);

    const k = kpiRes.rows[0];
    const nonCancelledCount = Math.max(
      0,
      (k?.total_orders ?? 0) - (k?.cancelled_count ?? 0)
    );
    const totalSalesPkr = k?.total_sales_pkr ?? 0;

    const analytics: PartnerAnalyticsData = {
      range,
      totalSalesPkr,
      totalOrders: k?.total_orders ?? 0,
      deliveredCount: k?.delivered_count ?? 0,
      cancelledCount: k?.cancelled_count ?? 0,
      pendingCount: k?.pending_count ?? 0,
      avgOrderValuePkr:
        nonCancelledCount > 0 ? Math.round(totalSalesPkr / nonCancelledCount) : 0,
      topDishes: topRes.rows.map((r) => ({
        itemName: r.item_name,
        totalQty: r.total_qty,
        totalRevenuePkr: r.total_revenue_pkr,
      })),
    };

    return NextResponse.json({ analytics });
  } catch {
    return NextResponse.json(
      { error: "Could not load analytics." },
      { status: 500 }
    );
  }
}
