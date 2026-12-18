import crypto from "node:crypto";
import { after, NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { getPool } from "@/lib/db";
import { calculateDeliveryPricing } from "@/lib/delivery-pricing";
import { getRestaurantBySlugLive } from "@/lib/restaurants";
import { formatStoreHours } from "@/lib/store-hours";
import { sendWhatsAppMessage } from "@/lib/whatsapp";

function resolveSiteUrl(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  try {
    const reqUrl = new URL(request.url);
    return reqUrl.origin.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

interface OrderItemInput {
  menuItemId: string;
  quantity: number;
}

interface CreateOrderBody {
  restaurantSlug?: unknown;
  customerName?: unknown;
  customerPhone?: unknown;
  deliveryAddress?: unknown;
  notes?: unknown;
  orderType?: unknown;
  promoCode?: unknown;
  customerLat?: unknown;
  customerLng?: unknown;
  items?: unknown;
}

function generateOrderCode(): string {
  const num = crypto.randomInt(1000, 9999);
  return `ZLM-${num}`;
}

export async function POST(request: Request) {
  let body: CreateOrderBody;
  try {
    body = (await request.json()) as CreateOrderBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const restaurantSlug =
    typeof body.restaurantSlug === "string" ? body.restaurantSlug.trim() : "";
  const customerName =
    typeof body.customerName === "string" ? body.customerName.trim() : "";
  const customerPhone =
    typeof body.customerPhone === "string" ? body.customerPhone.trim() : "";
  const deliveryAddress =
    typeof body.deliveryAddress === "string" ? body.deliveryAddress.trim() : "";
  const notes =
    typeof body.notes === "string" ? body.notes.trim().slice(0, 300) : null;
  const orderType = body.orderType === "pickup" ? "pickup" : "delivery";
  const customerLat =
    typeof body.customerLat === "number" &&
    Number.isFinite(body.customerLat) &&
    body.customerLat >= -90 &&
    body.customerLat <= 90
      ? body.customerLat
      : null;
  const customerLng =
    typeof body.customerLng === "number" &&
    Number.isFinite(body.customerLng) &&
    body.customerLng >= -180 &&
    body.customerLng <= 180
      ? body.customerLng
      : null;
  const promoCode =
    typeof body.promoCode === "string"
      ? body.promoCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "")
      : "";

  if (
    !restaurantSlug ||
    customerName.length < 2 ||
    customerName.length > 120 ||
    customerPhone.length < 7 ||
    customerPhone.length > 30 ||
    deliveryAddress.length < 5 ||
    deliveryAddress.length > 400
  ) {
    return NextResponse.json(
      { error: "Please provide valid name, phone, and delivery address." },
      { status: 400 }
    );
  }

  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 30) {
    return NextResponse.json(
      { error: "Please select at least 1 menu item." },
      { status: 400 }
    );
  }

  const parsedItems: OrderItemInput[] = [];
  for (const raw of body.items) {
    if (
      typeof raw !== "object" ||
      raw === null ||
      typeof (raw as OrderItemInput).menuItemId !== "string" ||
      typeof (raw as OrderItemInput).quantity !== "number" ||
      !Number.isInteger((raw as OrderItemInput).quantity) ||
      (raw as OrderItemInput).quantity < 1 ||
      (raw as OrderItemInput).quantity > 50
    ) {
      return NextResponse.json(
        { error: "Invalid order item or quantity." },
        { status: 400 }
      );
    }
    parsedItems.push({
      menuItemId: (raw as OrderItemInput).menuItemId,
      quantity: (raw as OrderItemInput).quantity,
    });
  }

  const restaurant = await getRestaurantBySlugLive(restaurantSlug);
  if (!restaurant) {
    return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
  }
  if (!restaurant.isOpen) {
    const hours = formatStoreHours(
      restaurant.openingTime,
      restaurant.closingTime
    );
    return NextResponse.json(
      {
        error: `This restaurant is currently closed for new orders. Timings: ${hours}.`,
      },
      { status: 400 }
    );
  }

  const menuMap = new Map(restaurant.menuItems.map((m) => [m.id, m]));
  let subtotalPkr = 0;
  const resolvedItems: Array<{
    menuItemId: string;
    name: string;
    unitPricePkr: number;
    quantity: number;
  }> = [];

  for (const item of parsedItems) {
    const menu = menuMap.get(item.menuItemId);
    if (!menu || !menu.isAvailable) {
      return NextResponse.json(
        { error: "One or more selected items are unavailable." },
        { status: 400 }
      );
    }
    subtotalPkr += menu.pricePkr * item.quantity;
    resolvedItems.push({
      menuItemId: menu.id,
      name: menu.name,
      unitPricePkr: menu.pricePkr,
      quantity: item.quantity,
    });
  }

  if (orderType === "delivery" && !restaurant.deliveryEnabled) {
    return NextResponse.json(
      { error: "Delivery is currently turned off by this restaurant. Please choose Self-Pickup." },
      { status: 400 }
    );
  }
  if (orderType === "pickup" && !restaurant.pickupEnabled) {
    return NextResponse.json(
      { error: "Self-Pickup is currently unavailable for this restaurant. Please choose Delivery." },
      { status: 400 }
    );
  }

  if (orderType === "delivery" && restaurant.minOrderPkr > 0 && subtotalPkr < restaurant.minOrderPkr) {
    return NextResponse.json(
      { error: `Minimum order for delivery is Rs. ${restaurant.minOrderPkr.toLocaleString()}.` },
      { status: 400 }
    );
  }

  const pricing = calculateDeliveryPricing({
    orderType,
    subtotalPkr,
    deliveryFeePkr: restaurant.deliveryFeePkr,
    freeDeliveryMinPkr: restaurant.freeDeliveryMinPkr,
    distancePricingEnabled: restaurant.distancePricingEnabled,
    baseDeliveryKm: restaurant.baseDeliveryKm,
    perKmFeePkr: restaurant.perKmFeePkr,
    maxDeliveryKm: restaurant.maxDeliveryKm,
    packagingFeePkr: restaurant.packagingFeePkr,
    restaurantLat: restaurant.latitude,
    restaurantLng: restaurant.longitude,
    customerLat,
    customerLng,
  });

  if (pricing.outOfRange) {
    return NextResponse.json(
      {
        error: `Your location is ~${pricing.distanceKm} km away, which exceeds this restaurant's ${restaurant.maxDeliveryKm} km delivery radius.`,
      },
      { status: 400 }
    );
  }

  const deliveryFeePkr = pricing.finalDeliveryFeePkr;
  const packagingFeePkr = pricing.packagingFeePkr;
  const distanceKm = pricing.distanceKm;
  const pool = getPool();
  const client = await pool.connect();

  let appliedPromoCode: string | null = null;
  let discountPkr = 0;

  if (promoCode) {
    const promoRes = await client.query<{
      code: string;
      discount_type: "flat" | "percent";
      discount_value: number;
      min_order_pkr: number;
    }>(
      `SELECT code, discount_type, discount_value, min_order_pkr
       FROM promo_codes
       WHERE (restaurant_id = $1 OR restaurant_id IS NULL)
         AND code = $2
         AND is_active = TRUE
         AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY restaurant_id NULLS LAST
       LIMIT 1`,
      [restaurant.id, promoCode]
    );
    const promo = promoRes.rows[0];
    if (promo && subtotalPkr >= promo.min_order_pkr) {
      appliedPromoCode = promo.code;
      discountPkr =
        promo.discount_type === "percent"
          ? Math.min(subtotalPkr, Math.round((subtotalPkr * promo.discount_value) / 100))
          : Math.min(subtotalPkr, promo.discount_value);
    }
  }

  const totalPkr = Math.max(
    0,
    subtotalPkr + deliveryFeePkr + packagingFeePkr - discountPkr
  );
  const orderCode = generateOrderCode();
  const customerSession = await getCustomerSession();

  // Reject orders from blocked customers (by logged-in session OR blocked phone number)
  const phoneLast10 = customerPhone.replace(/\D/g, "").slice(-10);
  const blockedCheck = await client.query<{ id: string }>(
    `SELECT id FROM customers
     WHERE is_blocked = TRUE
       AND (
         ($1::uuid IS NOT NULL AND id = $1::uuid)
         OR ($2 <> '' AND RIGHT(REGEXP_REPLACE(phone, '\\D', '', 'g'), 10) = $2)
       )
     LIMIT 1`,
    [customerSession?.customerId ?? null, phoneLast10]
  );
  if (blockedCheck.rows.length > 0) {
    client.release();
    return NextResponse.json(
      { error: "Your account has been blocked from placing orders on Khaofox." },
      { status: 403 }
    );
  }

  try {
    await client.query("BEGIN");

    const orderResult = await client.query<{ id: string }>(
      `INSERT INTO orders (
        restaurant_id,
        customer_id,
        order_code,
        customer_name,
        customer_phone,
        delivery_address,
        notes,
        delivery_fee_pkr,
        packaging_fee_pkr,
        distance_km,
        discount_pkr,
        promo_code,
        total_pkr,
        status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'pending')
      RETURNING id`,
      [
        restaurant.id,
        customerSession?.customerId ?? null,
        orderCode,
        customerName,
        customerPhone,
        deliveryAddress,
        notes,
        deliveryFeePkr,
        packagingFeePkr,
        distanceKm,
        discountPkr,
        appliedPromoCode,
        totalPkr,
      ]
    );

    const orderId = orderResult.rows[0].id;

    for (const item of resolvedItems) {
      await client.query(
        `INSERT INTO order_items (
          order_id,
          menu_item_id,
          item_name,
          unit_price_pkr,
          quantity
        ) VALUES ($1, $2, $3, $4, $5)`,
        [orderId, item.menuItemId, item.name, item.unitPricePkr, item.quantity]
      );
    }

    const restPhoneRes = await client.query<{ phone: string | null }>(
      `SELECT phone FROM restaurants WHERE id = $1 LIMIT 1`,
      [restaurant.id]
    );
    const restaurantPhone = restPhoneRes.rows[0]?.phone?.trim() || "";

    await client.query("COMMIT");

    const siteUrl = resolveSiteUrl(request);
    const trackPath = `/track?code=${encodeURIComponent(orderCode)}&phone=${encodeURIComponent(customerPhone)}`;
    const trackUrl = siteUrl ? `${siteUrl}${trackPath}` : trackPath;
    const partnerUrl = siteUrl ? `${siteUrl}/partner` : "/partner";

    const itemsSummary = resolvedItems
      .map(
        (item) =>
          `• ${item.quantity}x ${item.name} — Rs. ${(
            item.unitPricePkr * item.quantity
          ).toLocaleString()}`
      )
      .join("\n");

    const ownerLines = [
      `🔔 *NEW ORDER ALERT — Khaofox*`,
      `━━━━━━━━━━━━━━━━━━`,
      `*Order Code:* ${orderCode}`,
      `*Restaurant:* ${restaurant.name}`,
      `*Order Type:* ${orderType === "pickup" ? "Self-Pickup" : "Delivery"}`,
      ``,
      `👤 *Customer:* ${customerName}`,
      `📞 *Phone:* ${customerPhone}`,
      `📍 *Address:* ${deliveryAddress}${
        distanceKm !== null ? ` (~${distanceKm} km away)` : ""
      }`,
      ...(notes ? [`📝 *Notes:* ${notes}`] : []),
      ``,
      `🍽️ *Items:*`,
      itemsSummary,
      ``,
      `💰 *Subtotal:* Rs. ${subtotalPkr.toLocaleString()}`,
      ...(orderType === "delivery"
        ? [
            `🛵 *Delivery Fee:* ${
              deliveryFeePkr > 0
                ? `Rs. ${deliveryFeePkr.toLocaleString()}`
                : pricing.freeDeliveryUnlocked
                ? "FREE (Order Target Met)"
                : "Free"
            }`,
          ]
        : []),
      ...(packagingFeePkr > 0
        ? [`📦 *Packaging Fee:* Rs. ${packagingFeePkr.toLocaleString()}`]
        : []),
      ...(discountPkr > 0
        ? [
            `🏷️ *Promo${appliedPromoCode ? ` (${appliedPromoCode})` : ""}:* -Rs. ${discountPkr.toLocaleString()}`,
          ]
        : []),
      `✅ *Total (COD): Rs. ${totalPkr.toLocaleString()}*`,
      `━━━━━━━━━━━━━━━━━━`,
      `⚡ Accept / Manage Order: ${partnerUrl}`,
    ];

    const customerMessage = [
      `Assalam-o-Alaikum ${customerName}!`,
      `Your Khaofox order *${orderCode}* from *${restaurant.name}* has been placed.`,
      `Total (Cash on Delivery): *Rs. ${totalPkr.toLocaleString()}*`,
      ``,
      `📍 Track live status: ${trackUrl}`,
    ].join("\n");

    // Use Next.js after() so both WhatsApp notifications complete reliably on Vercel Serverless
    // without blocking the customer's checkout response.
    after(async () => {
      const jobs: Promise<void>[] = [
        sendWhatsAppMessage(customerPhone, customerMessage).catch((err) => {
          console.error("[WhatsApp] Customer order notification failed:", err);
        }),
      ];

      if (restaurantPhone) {
        jobs.push(
          sendWhatsAppMessage(restaurantPhone, ownerLines.join("\n")).catch(
            (err) => {
              console.error(
                "[WhatsApp] Restaurant owner order alert failed:",
                err
              );
            }
          )
        );
      }

      await Promise.allSettled(jobs);
    });

    return NextResponse.json(
      {
        ok: true,
        mode: "postgres",
        orderCode,
        totalPkr,
        status: "pending",
      },
      { status: 201 }
    );
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Could not save order. Please try again." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
