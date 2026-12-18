import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { query } from "@/lib/db";
import { getPublicVapidKey } from "@/lib/push";

export async function GET() {
  return NextResponse.json({
    publicKey: getPublicVapidKey(),
  });
}

export async function POST(request: Request) {
  let body: {
    orderCode?: unknown;
    customerPhone?: unknown;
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

  if (!endpoint.startsWith("https://") || !p256dh || !auth) {
    return NextResponse.json(
      { error: "Valid Web Push subscription is required." },
      { status: 400 }
    );
  }

  const orderCode =
    typeof body.orderCode === "string" && body.orderCode.trim()
      ? body.orderCode.trim().toUpperCase().slice(0, 20)
      : null;
  const customerPhone =
    typeof body.customerPhone === "string" && body.customerPhone.trim()
      ? body.customerPhone.trim().slice(0, 30)
      : null;
  const session = await getCustomerSession();

  try {
    await query(
      `INSERT INTO push_subscriptions (order_code, customer_id, customer_phone, endpoint, p256dh, auth)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (endpoint) DO UPDATE
       SET order_code = COALESCE(EXCLUDED.order_code, push_subscriptions.order_code),
           customer_id = COALESCE(EXCLUDED.customer_id, push_subscriptions.customer_id),
           customer_phone = COALESCE(EXCLUDED.customer_phone, push_subscriptions.customer_phone),
           p256dh = EXCLUDED.p256dh,
           auth = EXCLUDED.auth`,
      [
        orderCode,
        session?.customerId ?? null,
        customerPhone,
        endpoint,
        p256dh,
        auth,
      ]
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Could not save push subscription." },
      { status: 500 }
    );
  }
}
