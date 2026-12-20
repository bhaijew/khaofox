import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { query } from "@/lib/db";
import { normalizeAreaSlug } from "@/lib/engagement-engine";
import { getPublicVapidKey } from "@/lib/push";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

const ALLOWED_PUSH_HOST_PATTERNS: RegExp[] = [
  /^fcm\.googleapis\.com$/i,
  /^android\.googleapis\.com$/i,
  /^updates\.push\.services\.mozilla\.com$/i,
  /^updates-autopush\.stage\.mozaws\.net$/i,
  /^web\.push\.apple\.com$/i,
  /^[a-z0-9-]+\.push\.apple\.com$/i,
  /^[a-z0-9-]+\.notify\.windows\.com$/i,
  /^[a-z0-9-]+\.push\.samsungosp\.com$/i,
];

function isAllowedPushEndpoint(raw: string): boolean {
  if (!raw || raw.length > 1000) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password || parsed.port) return false;
    return ALLOWED_PUSH_HOST_PATTERNS.some((re) => re.test(parsed.hostname));
  } catch {
    return false;
  }
}

export async function GET() {
  return NextResponse.json({
    publicKey: getPublicVapidKey(),
  });
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    `push:sub:${getClientIp(request)}`,
    20,
    15 * 60_000
  );
  if (limited) return limited;

  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Please log in to enable live order push notifications." },
      { status: 401 }
    );
  }

  let body: {
    orderCode?: unknown;
    areaSlug?: unknown;
    subscription?: {
      endpoint?: unknown;
      keys?: { p256dh?: unknown; auth?: unknown };
    };
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const endpoint =
    typeof body.subscription?.endpoint === "string"
      ? body.subscription.endpoint.trim()
      : "";
  const p256dh =
    typeof body.subscription?.keys?.p256dh === "string"
      ? body.subscription.keys.p256dh.trim()
      : "";
  const auth =
    typeof body.subscription?.keys?.auth === "string"
      ? body.subscription.keys.auth.trim()
      : "";

  if (!isAllowedPushEndpoint(endpoint) || !p256dh || !auth) {
    return NextResponse.json(
      { error: "Valid browser Web Push subscription is required." },
      { status: 400 }
    );
  }

  const requestedOrderCode =
    typeof body.orderCode === "string" && body.orderCode.trim()
      ? body.orderCode.trim().toUpperCase().slice(0, 20)
      : null;

  try {
    // Only bind order_code if this authenticated customer actually owns that order
    let verifiedOrderCode: string | null = null;
    if (requestedOrderCode) {
      const ownOrder = await query<{ order_code: string }>(
        `SELECT order_code FROM orders
         WHERE UPPER(order_code) = $1 AND customer_id = $2
         LIMIT 1`,
        [requestedOrderCode, session.customerId]
      );
      if (ownOrder.rows[0]) {
        verifiedOrderCode = ownOrder.rows[0].order_code;
      }
    }

    const areaSlug =
      typeof body.areaSlug === "string" ? normalizeAreaSlug(body.areaSlug) : null;

    await query(
      `INSERT INTO push_subscriptions (order_code, customer_id, customer_phone, area_slug, endpoint, p256dh, auth)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (endpoint) DO UPDATE
       SET order_code = COALESCE(EXCLUDED.order_code, push_subscriptions.order_code),
           customer_id = EXCLUDED.customer_id,
           customer_phone = EXCLUDED.customer_phone,
           area_slug = COALESCE(EXCLUDED.area_slug, push_subscriptions.area_slug),
           p256dh = EXCLUDED.p256dh,
           auth = EXCLUDED.auth`,
      [
        verifiedOrderCode,
        session.customerId,
        session.phone,
        areaSlug,
        endpoint,
        p256dh,
        auth,
      ]
    );
    if (areaSlug) {
      await query(
        `UPDATE customers SET preferred_area_slug = $1 WHERE id = $2`,
        [areaSlug, session.customerId]
      ).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Could not save push subscription." },
      { status: 500 }
    );
  }
}
