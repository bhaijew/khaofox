import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  DEFAULT_CLOSING_TIME,
  DEFAULT_OPENING_TIME,
  getCurrentShiftWindow,
  type ShiftWindow,
} from "@/lib/store-hours";

export interface PartnerOrder {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  notes: string | null;
  deliveryFeePkr: number;
  packagingFeePkr: number;
  distanceKm: number | null;
  cancelReason: string | null;
  scheduledFor?: string | null;
  discountPkr: number;
  promoCode: string | null;
  totalPkr: number;
  paymentMethod?: "cod" | "easypaisa" | "jazzcash";
  paymentTid?: string | null;
  paymentProofUrl?: string | null;
  status: string;
  isSaved: boolean;
  createdAt: string;
  items: Array<{
    itemName: string;
    quantity: number;
    unitPricePkr: number;
  }>;
}

export interface PartnerOrdersSummary {
  totalOrders: number;
  totalRevenuePkr: number;
  deliveredCount: number;
  cancelledCount: number;
  savedCount: number;
}

interface OrderRow {
  id: string;
  order_code: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  notes: string | null;
  delivery_fee_pkr: number;
  packaging_fee_pkr: number | null;
  distance_km: string | number | null;
  cancel_reason: string | null;
  scheduled_for: string | null;
  discount_pkr: number;
  promo_code: string | null;
  total_pkr: number;
  payment_method: string | null;
  payment_tid: string | null;
  payment_proof_url: string | null;
  status: string;
  is_saved: boolean;
  created_at: string;
  items: Array<{
    itemName: string;
    quantity: number;
    unitPricePkr: number;
  }>;
}

const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_STATUSES = new Set([
  "pending",
  "accepted",
  "preparing",
  "out_for_delivery",
  "delivered",
  "cancelled",
]);

function mapOrderRow(r: OrderRow): PartnerOrder {
  return {
    id: r.id,
    orderCode: r.order_code,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    deliveryAddress: r.delivery_address,
    notes: r.notes,
    deliveryFeePkr: r.delivery_fee_pkr ?? 0,
    packagingFeePkr: r.packaging_fee_pkr ?? 0,
    distanceKm:
      r.distance_km !== null && r.distance_km !== undefined
        ? Number(r.distance_km)
        : null,
    cancelReason: r.cancel_reason ?? null,
    scheduledFor: r.scheduled_for ?? null,
    discountPkr: r.discount_pkr ?? 0,
    promoCode: r.promo_code,
    totalPkr: r.total_pkr,
    paymentMethod:
      r.payment_method === "easypaisa" || r.payment_method === "jazzcash"
        ? r.payment_method
        : "cod",
    paymentTid: r.payment_tid ?? null,
    paymentProofUrl: r.payment_proof_url ?? null,
    status: r.status,
    isSaved: Boolean(r.is_saved),
    createdAt: r.created_at,
    items: r.items ?? [],
  };
}

export async function GET(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope") === "history" ? "history" : "shift";

  try {
    // Load restaurant's configured opening/closing times for shift calculation
    const restRes = await query<{
      opening_time: string | null;
      closing_time: string | null;
    }>(
      `SELECT opening_time, closing_time FROM restaurants WHERE id = $1 LIMIT 1`,
      [session.restaurantId]
    );
    const rest = restRes.rows[0];
    const shiftInfo: ShiftWindow = getCurrentShiftWindow(
      rest?.opening_time ?? DEFAULT_OPENING_TIME,
      rest?.closing_time ?? DEFAULT_CLOSING_TIME
    );

    if (scope === "shift") {
      // Live Orders tab: ONLY real orders from the current business shift (auto-resets at opening time!)
      const [ordersResult, historyCountResult] = await Promise.all([
        query<OrderRow>(
          `SELECT
            o.id,
            o.order_code,
            o.customer_name,
            o.customer_phone,
            o.delivery_address,
            o.notes,
            o.delivery_fee_pkr,
            o.packaging_fee_pkr,
            o.distance_km,
            o.cancel_reason,
            o.scheduled_for::text AS scheduled_for,
            o.discount_pkr,
            o.promo_code,
            o.total_pkr,
            COALESCE(o.payment_method, 'cod') AS payment_method,
            o.payment_tid,
            CASE
              WHEN o.payment_proof_url IS NULL OR o.payment_proof_url = '' THEN NULL
              WHEN o.payment_proof_url LIKE 'data:%' THEN '/api/media/order-proof/' || o.id::text
              ELSE o.payment_proof_url
            END AS payment_proof_url,
            o.status,
            o.is_saved,
            o.created_at::text AS created_at,
            COALESCE(
              JSON_AGG(
                JSON_BUILD_OBJECT(
                  'itemName', oi.item_name,
                  'quantity', oi.quantity,
                  'unitPricePkr', oi.unit_price_pkr
                )
              ) FILTER (WHERE oi.id IS NOT NULL),
              '[]'
            ) AS items
          FROM orders o
          LEFT JOIN order_items oi ON oi.order_id = o.id
          WHERE o.restaurant_id = $1
            AND o.created_at >= $2::timestamptz
          GROUP BY o.id
          ORDER BY o.created_at DESC
          LIMIT 200`,
          [session.restaurantId, shiftInfo.shiftStartIso]
        ),
        query<{ total_all: number; saved_all: number }>(
          `SELECT
            COUNT(*)::int AS total_all,
            COUNT(*) FILTER (WHERE is_saved = TRUE)::int AS saved_all
          FROM orders
          WHERE restaurant_id = $1`,
          [session.restaurantId]
        ),
      ]);

      return NextResponse.json({
        scope: "shift",
        shiftInfo,
        totalHistoryCount: historyCountResult.rows[0]?.total_all ?? 0,
        savedCount: historyCountResult.rows[0]?.saved_all ?? 0,
        orders: ordersResult.rows.map(mapOrderRow),
      });
    }

    // History & Search mode: ALL previous orders saved in PostgreSQL
    const q = (searchParams.get("q") ?? "").trim().slice(0, 100);
    const status = (searchParams.get("status") ?? "all").trim();
    const fromDate = (searchParams.get("from") ?? "").trim();
    const toDate = (searchParams.get("to") ?? "").trim();
    const savedOnly = searchParams.get("savedOnly") === "true";

    const conditions: string[] = ["o.restaurant_id = $1"];
    const params: unknown[] = [session.restaurantId];

    if (status !== "all" && ALLOWED_STATUSES.has(status)) {
      params.push(status);
      conditions.push(`o.status = $${params.length}`);
    }

    if (savedOnly) {
      conditions.push(`o.is_saved = TRUE`);
    }

    if (VALID_DATE_RE.test(fromDate)) {
      // Start of day in Asia/Karachi (+05:00)
      params.push(`${fromDate}T00:00:00+05:00`);
      conditions.push(`o.created_at >= $${params.length}::timestamptz`);
    }

    if (VALID_DATE_RE.test(toDate)) {
      // End of day in Asia/Karachi (+05:00)
      params.push(`${toDate}T23:59:59.999+05:00`);
      conditions.push(`o.created_at <= $${params.length}::timestamptz`);
    }

    if (q.length > 0) {
      params.push(`%${q}%`);
      const p = `$${params.length}`;
      conditions.push(`(
        o.order_code ILIKE ${p}
        OR o.customer_name ILIKE ${p}
        OR o.customer_phone ILIKE ${p}
        OR o.delivery_address ILIKE ${p}
        OR COALESCE(o.notes, '') ILIKE ${p}
        OR COALESCE(o.payment_tid, '') ILIKE ${p}
        OR EXISTS (
          SELECT 1 FROM order_items oi2
          WHERE oi2.order_id = o.id AND oi2.item_name ILIKE ${p}
        )
      )`);
    }

    const whereClause = conditions.join(" AND ");

    const [ordersResult, summaryResult] = await Promise.all([
      query<OrderRow>(
        `SELECT
          o.id,
          o.order_code,
          o.customer_name,
          o.customer_phone,
          o.delivery_address,
          o.notes,
          o.delivery_fee_pkr,
          o.packaging_fee_pkr,
          o.distance_km,
          o.cancel_reason,
          o.scheduled_for::text AS scheduled_for,
          o.discount_pkr,
          o.promo_code,
          o.total_pkr,
          COALESCE(o.payment_method, 'cod') AS payment_method,
          o.payment_tid,
          CASE
            WHEN o.payment_proof_url IS NULL OR o.payment_proof_url = '' THEN NULL
            WHEN o.payment_proof_url LIKE 'data:%' THEN '/api/media/order-proof/' || o.id::text
            ELSE o.payment_proof_url
          END AS payment_proof_url,
          o.status,
          o.is_saved,
          o.created_at::text AS created_at,
          COALESCE(
            JSON_AGG(
              JSON_BUILD_OBJECT(
                'itemName', oi.item_name,
                'quantity', oi.quantity,
                'unitPricePkr', oi.unit_price_pkr
              )
            ) FILTER (WHERE oi.id IS NOT NULL),
            '[]'
          ) AS items
        FROM orders o
        LEFT JOIN order_items oi ON oi.order_id = o.id
        WHERE ${whereClause}
        GROUP BY o.id
        ORDER BY o.created_at DESC
        LIMIT 250`,
        params
      ),
      query<{
        total_orders: number;
        total_revenue_pkr: number;
        delivered_count: number;
        cancelled_count: number;
        saved_count: number;
      }>(
        `SELECT
          COUNT(*)::int AS total_orders,
          COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN o.total_pkr ELSE 0 END), 0)::int AS total_revenue_pkr,
          COUNT(*) FILTER (WHERE o.status = 'delivered')::int AS delivered_count,
          COUNT(*) FILTER (WHERE o.status = 'cancelled')::int AS cancelled_count,
          COUNT(*) FILTER (WHERE o.is_saved = TRUE)::int AS saved_count
        FROM orders o
        WHERE ${whereClause}`,
        params
      ),
    ]);

    const s = summaryResult.rows[0];
    const summary: PartnerOrdersSummary = {
      totalOrders: s?.total_orders ?? 0,
      totalRevenuePkr: s?.total_revenue_pkr ?? 0,
      deliveredCount: s?.delivered_count ?? 0,
      cancelledCount: s?.cancelled_count ?? 0,
      savedCount: s?.saved_count ?? 0,
    };

    return NextResponse.json({
      scope: "history",
      shiftInfo,
      summary,
      orders: ordersResult.rows.map(mapOrderRow),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load orders." },
      { status: 500 }
    );
  }
}
