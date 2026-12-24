import { NextResponse } from "next/server";
import { logCustomerActivity } from "@/lib/customer-activity";
import { getCustomerSession } from "@/lib/customer-auth";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ ok: false }, { status: 200 });
  }

  const limited = enforceRateLimit(
    `cust:act:${session.customerId}:${getClientIp(request)}`,
    60,
    5 * 60_000
  );
  if (limited) return limited;

  let body: {
    eventType?: unknown;
    restaurantName?: unknown;
    path?: unknown;
    itemName?: unknown;
    variantName?: unknown;
    quantity?: unknown;
    pricePkr?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const eventType = typeof body.eventType === "string" ? body.eventType.trim() : "";
  const restaurantName =
    typeof body.restaurantName === "string"
      ? body.restaurantName.trim().slice(0, 120)
      : null;
  const path =
    typeof body.path === "string" ? body.path.trim().slice(0, 255) : null;

  if (eventType === "visit") {
    const label = restaurantName
      ? `Visited ${restaurantName} menu (${path || "/"})`
      : `Returned to site (${path || "/"})`;
    await logCustomerActivity({
      customerId: session.customerId,
      eventType: "visit",
      restaurantName,
      path: path || "/",
      summary: label,
    });
    return NextResponse.json({ ok: true });
  }

  if (eventType === "cart_add") {
    const itemName =
      typeof body.itemName === "string" ? body.itemName.trim().slice(0, 120) : "";
    if (!itemName) {
      return NextResponse.json({ error: "itemName required." }, { status: 400 });
    }
    const variantName =
      typeof body.variantName === "string" ? body.variantName.trim().slice(0, 60) : "";
    const qty =
      typeof body.quantity === "number" && Number.isFinite(body.quantity)
        ? Math.max(1, Math.min(50, Math.round(body.quantity)))
        : 1;
    const pricePkr =
      typeof body.pricePkr === "number" && Number.isFinite(body.pricePkr)
        ? Math.max(0, Math.round(body.pricePkr))
        : 0;

    const itemLabel = variantName ? `${itemName} (${variantName})` : itemName;
    const summary = `Added ${qty}x ${itemLabel}${
      pricePkr > 0 ? ` — Rs. ${(pricePkr * qty).toLocaleString()}` : ""
    }${restaurantName ? ` at ${restaurantName}` : ""}`;

    await logCustomerActivity({
      customerId: session.customerId,
      eventType: "cart_add",
      restaurantName,
      path,
      summary,
      meta: { itemName, variantName: variantName || null, qty, pricePkr },
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported eventType." }, { status: 400 });
}
