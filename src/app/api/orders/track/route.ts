import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

function normalizeDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

export async function GET(request: Request) {
  const limited = enforceRateLimit(
    `track:ip:${getClientIp(request)}`,
    25,
    5 * 60_000
  );
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code")?.trim().toUpperCase() ?? "";
  const phone = searchParams.get("phone")?.trim() ?? "";

  if (!code || !/^[A-Z0-9]{2,8}-\d{3,6}$/.test(code) || normalizeDigits(phone).length < 7) {
    return NextResponse.json(
      { error: "Please enter a valid Order Code (e.g. CB-0001 or ZLM-1234) and phone number." },
      { status: 400 }
    );
  }

  const inputDigits = normalizeDigits(phone);

  try {
    const result = await query<{
      order_code: string;
      customer_phone: string;
      status: string;
      cancel_reason: string | null;
      scheduled_for: string | null;
      delivery_fee_pkr: number;
      packaging_fee_pkr: number | null;
      total_pkr: number;
      created_at: string;
      updated_at: string;
      restaurant_name: string;
      restaurant_slug: string;
      delivery_time_mins: number;
      busy_mode: boolean | null;
      busy_extra_mins: number | null;
      items: Array<{ itemName: string; quantity: number; unitPricePkr: number }>;
    }>(
      `SELECT
        o.order_code,
        o.customer_phone,
        o.status,
        o.cancel_reason,
        o.scheduled_for::text AS scheduled_for,
        o.delivery_fee_pkr,
        o.packaging_fee_pkr,
        o.total_pkr,
        o.created_at::text AS created_at,
        o.updated_at::text AS updated_at,
        r.name AS restaurant_name,
        r.slug AS restaurant_slug,
        r.delivery_time_mins,
        r.busy_mode,
        r.busy_extra_mins,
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
      INNER JOIN restaurants r ON r.id = o.restaurant_id
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE UPPER(o.order_code) = $1
      GROUP BY o.id, r.name, r.slug, r.delivery_time_mins, r.busy_mode, r.busy_extra_mins
      LIMIT 1`,
      [code]
    );

    const row = result.rows[0];
    if (!row) {
      return NextResponse.json(
        { error: "Order not found or phone number does not match." },
        { status: 404 }
      );
    }

    const storedDigits = normalizeDigits(row.customer_phone);
    const compareLen =
      storedDigits.length >= 10 && inputDigits.length >= 10 ? 10 : 7;
    if (
      storedDigits.slice(-compareLen) !== inputDigits.slice(-compareLen)
    ) {
      return NextResponse.json(
        { error: "Order not found or phone number does not match." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      order: {
        orderCode: row.order_code,
        status: row.status,
        cancelReason: row.cancel_reason ?? null,
        scheduledFor: row.scheduled_for ?? null,
        deliveryFeePkr: row.delivery_fee_pkr ?? 0,
        packagingFeePkr: row.packaging_fee_pkr ?? 0,
        totalPkr: row.total_pkr,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        restaurantName: row.restaurant_name,
        restaurantSlug: row.restaurant_slug,
        deliveryTimeMins:
          row.delivery_time_mins + (row.busy_mode ? row.busy_extra_mins ?? 15 : 0),
        busyMode: Boolean(row.busy_mode),
        items: row.items ?? [],
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Could not look up order." },
      { status: 500 }
    );
  }
}
