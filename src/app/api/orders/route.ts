import crypto from "node:crypto";
import { after, NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { logCustomerActivity } from "@/lib/customer-activity";
import { getPool, query } from "@/lib/db";
import { calculateDeliveryPricing } from "@/lib/delivery-pricing";
import {
  findDhokAmbVillageById,
  findNearestDhokAmbVillage,
  isVillageDeliveryRestaurant,
} from "@/lib/dhok-amb-villages";
import { publishPartnerOrderEvent } from "@/lib/realtime";
import { isReferralEnabled } from "@/lib/site-settings";
import {
  normalizeAddonsConfig,
  normalizeVariantsConfig,
  type ProductAddonsConfig,
} from "@/lib/restaurants";
import {
  computeEffectiveIsOpen,
  DEFAULT_CLOSING_TIME,
  DEFAULT_OPENING_TIME,
  getClosedBannerMessage,
  normalizeTimeHHMM,
} from "@/lib/store-hours";
import { sendWhatsAppMessageWithRetry } from "@/lib/whatsapp";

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
  selectedVariant: string | null;
  selectedAddons: string[];
}

interface CreateOrderBody {
  restaurantSlug?: unknown;
  customerName?: unknown;
  customerPhone?: unknown;
  deliveryAddress?: unknown;
  notes?: unknown;
  orderType?: unknown;
  villageId?: unknown;
  promoCode?: unknown;
  customerLat?: unknown;
  customerLng?: unknown;
  scheduledFor?: unknown;
  paymentMethod?: unknown;
  paymentTid?: unknown;
  paymentProofUrl?: unknown;
  items?: unknown;
}

const SAFE_PROOF_IMAGE_RE =
  /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_PROOF_IMAGE_LEN = 1_100_000; // ~800KB binary

function deriveShopCode(name: string): string {
  const words = (name || "")
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => w[0].toUpperCase())
      .join("");
  }
  const single = (words[0] || "KF").toUpperCase();
  return single.slice(0, 3).padEnd(2, "X");
}

function formatShopOrderCode(shopCode: string, seq: number): string {
  return `${shopCode}-${String(seq).padStart(4, "0")}`;
}

export async function POST(request: Request) {
  // Strictly require an authenticated customer session before placing any order
  const customerSession = await getCustomerSession();
  if (!customerSession) {
    return NextResponse.json(
      {
        error: "Please log in with WhatsApp or Email to place an order.",
        requireLogin: true,
      },
      { status: 401 }
    );
  }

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
  const orderType: "delivery" | "pickup" | "dine_in" =
    body.orderType === "pickup"
      ? "pickup"
      : body.orderType === "dine_in"
      ? "dine_in"
      : "delivery";
  const villageId =
    typeof body.villageId === "string" ? body.villageId.trim() : "";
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

  const paymentMethod: "cod" | "easypaisa" | "jazzcash" =
    body.paymentMethod === "easypaisa"
      ? "easypaisa"
      : body.paymentMethod === "jazzcash"
      ? "jazzcash"
      : "cod";
  const paymentTid =
    typeof body.paymentTid === "string" && body.paymentTid.trim().length > 0
      ? body.paymentTid.trim().slice(0, 80)
      : null;
  const rawPaymentProof =
    typeof body.paymentProofUrl === "string" &&
    body.paymentProofUrl.trim().length > 0
      ? body.paymentProofUrl.trim()
      : null;

  if (
    rawPaymentProof &&
    (rawPaymentProof.length > MAX_PROOF_IMAGE_LEN ||
      !SAFE_PROOF_IMAGE_RE.test(rawPaymentProof))
  ) {
    return NextResponse.json(
      {
        error:
          "Payment screenshot must be a valid PNG/JPG/WebP image under 800KB.",
      },
      { status: 400 }
    );
  }

  let scheduledForIso: string | null = null;
  if (typeof body.scheduledFor === "string" && body.scheduledFor.trim().length > 0) {
    const parsedDate = new Date(body.scheduledFor.trim());
    const diffMs = parsedDate.getTime() - Date.now();
    if (!Number.isFinite(parsedDate.getTime()) || diffMs < 15 * 60_000 || diffMs > 48 * 60 * 60_000) {
      return NextResponse.json(
        { error: "Scheduled pre-order time must be between 15 minutes and 48 hours from now." },
        { status: 400 }
      );
    }
    scheduledForIso = parsedDate.toISOString();
  }

  const finalCustomerPhone =
    orderType === "dine_in" && customerPhone.length < 7
      ? "Dine-In Guest"
      : customerPhone;
  const finalDeliveryAddress =
    orderType === "dine_in"
      ? deliveryAddress || "Dine-In Only (At Restaurant)"
      : deliveryAddress;

  if (
    !restaurantSlug ||
    customerName.length < 2 ||
    customerName.length > 120 ||
    (orderType !== "dine_in" &&
      (customerPhone.length < 7 || customerPhone.length > 30)) ||
    (orderType !== "dine_in" &&
      (deliveryAddress.length < 5 || deliveryAddress.length > 400))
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
    const rawAddons = Array.isArray((raw as { selectedAddons?: unknown }).selectedAddons)
      ? ((raw as { selectedAddons: unknown[] }).selectedAddons)
          .filter((a): a is string => typeof a === "string" && a.trim().length > 0)
          .map((a) => a.trim().slice(0, 80))
          .slice(0, 20)
      : [];

    const rawVariant =
      typeof (raw as { selectedVariant?: unknown }).selectedVariant === "string" &&
      (raw as { selectedVariant: string }).selectedVariant.trim().length > 0
        ? (raw as { selectedVariant: string }).selectedVariant.trim().slice(0, 50)
        : null;

    parsedItems.push({
      menuItemId: (raw as OrderItemInput).menuItemId,
      quantity: (raw as OrderItemInput).quantity,
      selectedVariant: rawVariant,
      selectedAddons: rawAddons,
    });
  }

  const safeSlug = restaurantSlug.toLowerCase();
  if (!/^[a-z0-9-]+$/.test(safeSlug)) {
    return NextResponse.json({ error: "Invalid restaurant." }, { status: 400 });
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 100% LIVE DATABASE READ (zero cache): fetch authoritative restaurant settings & prices
    const restRes = await client.query<{
      id: string;
      name: string;
      slug: string;
      phone: string | null;
      delivery_fee_pkr: number;
      min_order_pkr: number;
      free_delivery_min_pkr: number | null;
      distance_pricing_enabled: boolean | null;
      base_delivery_km: string | number | null;
      per_km_fee_pkr: number | null;
      max_delivery_km: string | number | null;
      delivery_enabled: boolean | null;
      pickup_enabled: boolean | null;
      packaging_fee_pkr: number | null;
      latitude: number | null;
      longitude: number | null;
      is_open: boolean;
      opening_time: string | null;
      closing_time: string | null;
      last_order_time: string | null;
      enforce_schedule: boolean | null;
      auto_discount_percent: number | null;
      auto_discount_min_pkr: number | null;
      dine_in_deal_enabled: boolean | null;
      dine_in_deal_expires_at: string | null;
      online_payment_allowed: boolean | null;
      online_payment_enabled: boolean | null;
      easypaisa_number: string | null;
      jazzcash_number: string | null;
    }>(
      `SELECT
         r.id,
         r.name,
         r.slug,
         r.phone,
         r.delivery_fee_pkr,
         r.min_order_pkr,
         r.free_delivery_min_pkr,
         r.distance_pricing_enabled,
         r.base_delivery_km,
         r.per_km_fee_pkr,
         r.max_delivery_km,
         r.delivery_enabled,
         r.pickup_enabled,
         r.packaging_fee_pkr,
         r.latitude,
         r.longitude,
         r.is_open,
         r.opening_time,
         r.closing_time,
         r.last_order_time,
         r.enforce_schedule,
         COALESCE(r.auto_discount_percent, 0) AS auto_discount_percent,
         COALESCE(r.auto_discount_min_pkr, 0) AS auto_discount_min_pkr,
         COALESCE(r.dine_in_deal_enabled, FALSE) AS dine_in_deal_enabled,
         r.dine_in_deal_expires_at::text AS dine_in_deal_expires_at,
         COALESCE(r.online_payment_allowed, FALSE) AS online_payment_allowed,
         COALESCE(r.online_payment_enabled, FALSE) AS online_payment_enabled,
         r.easypaisa_number,
         r.jazzcash_number
       FROM restaurants r
       INNER JOIN areas a ON a.id = r.area_id
       WHERE r.slug = $1 AND r.is_active = TRUE AND a.is_active = TRUE
       LIMIT 1`,
      [safeSlug]
    );

    const restRow = restRes.rows[0];
    if (!restRow) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
    }

    const openingTime = normalizeTimeHHMM(restRow.opening_time, DEFAULT_OPENING_TIME);
    const closingTime = normalizeTimeHHMM(restRow.closing_time, DEFAULT_CLOSING_TIME);
    const lastOrderTime = restRow.last_order_time
      ? normalizeTimeHHMM(restRow.last_order_time, "") || null
      : null;
    const scheduleState = {
      manualIsOpen: restRow.is_open ?? true,
      openingTime,
      closingTime,
      lastOrderTime,
      enforceSchedule: Boolean(restRow.enforce_schedule),
    };
    const effectiveIsOpen = computeEffectiveIsOpen(scheduleState);

    // Allow scheduled pre-orders even if restaurant is currently closed!
    if (!effectiveIsOpen && !scheduledForIso) {
      await client.query("ROLLBACK");
      const closedMsg = getClosedBannerMessage(scheduleState);
      return NextResponse.json(
        {
          error: `${closedMsg} You can still schedule a Pre-Order for later!`,
        },
        { status: 400 }
      );
    }

    const deliveryEnabled = restRow.delivery_enabled ?? true;
    const pickupEnabled = restRow.pickup_enabled ?? true;
    if (orderType === "delivery" && !deliveryEnabled) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Delivery is currently turned off by this restaurant. Please choose Self-Pickup." },
        { status: 400 }
      );
    }
    if (orderType === "pickup" && !pickupEnabled) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Self-Pickup is currently unavailable for this restaurant. Please choose Delivery." },
        { status: 400 }
      );
    }

    // Validate EasyPaisa / JazzCash online transfer strictly against Super Admin + Partner settings
    let finalPaymentTid: string | null = null;
    let finalPaymentProof: string | null = null;
    if (paymentMethod !== "cod") {
      const onlineActive = Boolean(
        restRow.online_payment_allowed && restRow.online_payment_enabled
      );
      if (!onlineActive) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          {
            error:
              "Online transfer is not enabled for this restaurant. Please choose Cash on Delivery.",
          },
          { status: 400 }
        );
      }
      if (paymentMethod === "easypaisa" && !restRow.easypaisa_number?.trim()) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "EasyPaisa is not configured for this restaurant." },
          { status: 400 }
        );
      }
      if (paymentMethod === "jazzcash" && !restRow.jazzcash_number?.trim()) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "JazzCash is not configured for this restaurant." },
          { status: 400 }
        );
      }
      if (!paymentTid && !rawPaymentProof) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          {
            error:
              "Please enter the Transaction ID (TID) or upload a payment screenshot.",
          },
          { status: 400 }
        );
      }
      finalPaymentTid = paymentTid;
      finalPaymentProof = rawPaymentProof;
    }

    // Verify authenticated customer still exists and is NOT permanently or temporarily blocked
    const phoneLast10 = customerPhone.replace(/\D/g, "").slice(-10);
    const customerVerify = await client.query<{
      id: string;
      is_blocked: boolean;
      temp_blocked_until: string | null;
      block_reason: string | null;
    }>(
      `SELECT id, COALESCE(is_blocked, FALSE) AS is_blocked,
              temp_blocked_until::text AS temp_blocked_until,
              block_reason
       FROM customers
       WHERE id = $1
       LIMIT 1`,
      [customerSession.customerId]
    );
    if (customerVerify.rows.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        {
          error: "Your session has expired. Please log in again to place an order.",
          requireLogin: true,
        },
        { status: 401 }
      );
    }
    if (customerVerify.rows[0].is_blocked) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Your account has been blocked from placing orders on Khaofox." },
        { status: 403 }
      );
    }
    const tempUntil = customerVerify.rows[0].temp_blocked_until;
    if (tempUntil && new Date(tempUntil).getTime() > Date.now()) {
      await client.query("ROLLBACK");
      const untilPkt = new Date(tempUntil).toLocaleString("en-PK", {
        timeZone: "Asia/Karachi",
        dateStyle: "medium",
        timeStyle: "short",
      });
      return NextResponse.json(
        {
          error: `Your account is temporarily blocked until ${untilPkt} PKT due to 3 cancelled orders. Please contact Khaofox support if you believe this is a mistake.`,
        },
        { status: 403 }
      );
    }
    const blockedCheck = await client.query<{ id: string; temp_blocked_until: string | null }>(
      `SELECT id, temp_blocked_until::text AS temp_blocked_until FROM customers
       WHERE (is_blocked = TRUE OR (temp_blocked_until IS NOT NULL AND temp_blocked_until > NOW()))
         AND $1 <> ''
         AND RIGHT(REGEXP_REPLACE(phone, '\\D', '', 'g'), 10) = $1
       LIMIT 1`,
      [phoneLast10]
    );
    if (blockedCheck.rows.length > 0) {
      await client.query("ROLLBACK");
      const phoneTemp = blockedCheck.rows[0].temp_blocked_until;
      return NextResponse.json(
        {
          error:
            phoneTemp && new Date(phoneTemp).getTime() > Date.now()
              ? "This phone number is temporarily blocked due to repeated cancelled orders."
              : "Your account has been blocked from placing orders on Khaofox.",
        },
        { status: 403 }
      );
    }

    // 100% LIVE DATABASE MENU, VARIANT & ADDON PRICES (never trust any client-supplied price)
    const requestedIds = Array.from(new Set(parsedItems.map((i) => i.menuItemId)));
    const menuRes = await client.query<{
      id: string;
      name: string;
      category: string;
      price_pkr: number;
      variants_config: unknown;
      addons_config: Partial<ProductAddonsConfig> | null;
      is_available: boolean;
    }>(
      `SELECT id, name, category, price_pkr, variants_config, addons_config, is_available
       FROM menu_items
       WHERE restaurant_id = $1 AND id = ANY($2::uuid[])`,
      [restRow.id, requestedIds]
    );

    const menuMap = new Map(menuRes.rows.map((m) => [m.id, m]));
    let subtotalPkr = 0;
    let nonPizzaSubtotalPkr = 0;
    const resolvedItems: Array<{
      menuItemId: string;
      name: string;
      unitPricePkr: number;
      quantity: number;
    }> = [];

    for (const item of parsedItems) {
      const dbMenu = menuMap.get(item.menuItemId);
      if (!dbMenu || !dbMenu.is_available) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "One or more selected items are unavailable." },
          { status: 400 }
        );
      }

      // Resolve required variant price strictly from DB variants_config
      const dbVariants = normalizeVariantsConfig(dbMenu.variants_config);
      let basePricePkr = dbMenu.price_pkr;
      let matchedVariantName: string | null = null;
      if (dbVariants.length > 0) {
        const requestedKey = item.selectedVariant?.toLowerCase() ?? "";
        const matched =
          dbVariants.find((v) => v.name.toLowerCase() === requestedKey) ??
          dbVariants[0];
        basePricePkr = matched.pricePkr;
        matchedVariantName = matched.name;
      }

      const dineInDealActive =
        Boolean(restRow.dine_in_deal_enabled) &&
        (!restRow.dine_in_deal_expires_at ||
          new Date(restRow.dine_in_deal_expires_at).getTime() > Date.now());
      if (
        orderType === "dine_in" &&
        dineInDealActive &&
        dbMenu.category.toLowerCase().includes("pizza")
      ) {
        const vLower = (matchedVariantName ?? "").toLowerCase();
        if (safeSlug === "bella-vita-527") {
          if (vLower.includes("small")) basePricePkr = 450;
          else if (vLower.includes("medium")) basePricePkr = 750;
          else if (vLower.includes("large")) basePricePkr = 950;
        } else if (vLower.includes("large")) {
          basePricePkr = 1000;
        }
      }

      // Verify selected addons strictly against DB addons_config prices
      let addonsUnitPricePkr = 0;
      const matchedAddonNames: string[] = [];
      if (item.selectedAddons.length > 0) {
        const cfg = normalizeAddonsConfig(dbMenu.addons_config);
        const allDbAddons = [
          ...cfg.toppings,
          ...cfg.veggies,
          ...cfg.baseSauces,
          ...cfg.frequentlyBought,
        ];
        const addonLookup = new Map<string, { name: string; pricePkr: number }>();
        for (const opt of allDbAddons) {
          addonLookup.set(opt.name.toLowerCase(), opt);
        }
        const usedKeys = new Set<string>();
        for (const rawAddonName of item.selectedAddons) {
          const normalizedName = rawAddonName.includes(":")
            ? rawAddonName.split(":").slice(1).join(":").trim().toLowerCase()
            : rawAddonName.toLowerCase();
          if (usedKeys.has(normalizedName)) continue;
          const dbOpt = addonLookup.get(normalizedName);
          if (dbOpt) {
            usedKeys.add(normalizedName);
            addonsUnitPricePkr += dbOpt.pricePkr;
            matchedAddonNames.push(dbOpt.name);
          }
        }
      }

      const verifiedUnitPricePkr = basePricePkr + addonsUnitPricePkr;
      const detailParts = [
        ...(matchedVariantName ? [matchedVariantName] : []),
        ...(matchedAddonNames.length > 0 ? [`+${matchedAddonNames.join(", ")}`] : []),
      ];
      const itemLabel =
        detailParts.length > 0
          ? `${dbMenu.name} (${detailParts.join(" • ")})`.slice(0, 150)
          : dbMenu.name;

      const lineTotal = verifiedUnitPricePkr * item.quantity;
      subtotalPkr += lineTotal;
      if (!dbMenu.category.toLowerCase().includes("pizza")) {
        nonPizzaSubtotalPkr += lineTotal;
      }
      resolvedItems.push({
        menuItemId: dbMenu.id,
        name: itemLabel,
        unitPricePkr: verifiedUnitPricePkr,
        quantity: item.quantity,
      });
    }

    const minOrderPkr = restRow.min_order_pkr ?? 0;
    if (orderType === "delivery" && minOrderPkr > 0 && subtotalPkr < minOrderPkr) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: `Minimum order for delivery is Rs. ${minOrderPkr.toLocaleString()}.` },
        { status: 400 }
      );
    }

    const maxDeliveryKm = Number(restRow.max_delivery_km ?? 0);
    const effectiveMaxKm = maxDeliveryKm > 0 ? maxDeliveryKm : 25;
    const pricing = calculateDeliveryPricing({
      orderType: orderType === "delivery" ? "delivery" : "pickup",
      subtotalPkr,
      deliveryFeePkr: restRow.delivery_fee_pkr ?? 0,
      freeDeliveryMinPkr: restRow.free_delivery_min_pkr ?? 0,
      distancePricingEnabled: Boolean(restRow.distance_pricing_enabled),
      baseDeliveryKm: Number(restRow.base_delivery_km ?? 3),
      perKmFeePkr: restRow.per_km_fee_pkr ?? 0,
      maxDeliveryKm,
      packagingFeePkr: restRow.packaging_fee_pkr ?? 0,
      restaurantLat: restRow.latitude ?? null,
      restaurantLng: restRow.longitude ?? null,
      customerLat,
      customerLng,
    });

    if (pricing.locationRequired) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        {
          error:
            maxDeliveryKm > 0
              ? `Live GPS location is required to verify you are within this restaurant's ${maxDeliveryKm} km delivery radius. Please turn on your location.`
              : "Live GPS location is required for delivery orders. Please turn on your location.",
        },
        { status: 400 }
      );
    }

    if (pricing.outOfRange) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        {
          error: `Your location is ~${pricing.distanceKm} km away, which exceeds this restaurant's ${effectiveMaxKm} km delivery radius.`,
        },
        { status: 400 }
      );
    }

    const selectedVillage =
      isVillageDeliveryRestaurant(safeSlug) && orderType === "delivery"
        ? findDhokAmbVillageById(villageId, safeSlug) ??
          (customerLat !== null && customerLng !== null
            ? findNearestDhokAmbVillage(customerLat, customerLng, safeSlug)
            : null)
        : null;
    const deliveryFeePkr = selectedVillage
      ? selectedVillage.feePkr
      : pricing.finalDeliveryFeePkr;
    const packagingFeePkr = pricing.packagingFeePkr;
    const distanceKm = pricing.distanceKm ?? selectedVillage?.distanceKm ?? null;

    let appliedPromoCode: string | null = null;
    let discountPkr = 0;

    if (promoCode) {
      const promoRes = await client.query<{
        id: string;
        code: string;
        discount_type: "flat" | "percent";
        discount_value: number;
        min_order_pkr: number;
        max_uses: number | null;
        uses_count: number;
        owner_customer_id: string | null;
      }>(
        `SELECT id, code, discount_type, discount_value, min_order_pkr, max_uses, uses_count, owner_customer_id
         FROM promo_codes
         WHERE (restaurant_id = $1 OR restaurant_id IS NULL)
           AND code = $2
           AND is_active = TRUE
           AND (expires_at IS NULL OR expires_at > NOW())
           AND (max_uses IS NULL OR uses_count < max_uses)
           AND (owner_customer_id IS NULL OR owner_customer_id = $3)
         ORDER BY restaurant_id NULLS LAST
         LIMIT 1
         FOR UPDATE`,
        [restRow.id, promoCode, customerSession.customerId]
      );
      const promo = promoRes.rows[0];
      if (promo && subtotalPkr >= promo.min_order_pkr) {
        appliedPromoCode = promo.code;
        discountPkr =
          promo.discount_type === "percent"
            ? Math.min(subtotalPkr, Math.round((subtotalPkr * promo.discount_value) / 100))
            : Math.min(subtotalPkr, promo.discount_value);
        await client.query(
          `UPDATE promo_codes SET uses_count = uses_count + 1 WHERE id = $1`,
          [promo.id]
        );
      }
    }

    const autoPct = Number(restRow.auto_discount_percent ?? 0);
    const autoMin = Number(restRow.auto_discount_min_pkr ?? 0);
    const autoEligibleSubtotal =
      safeSlug === "bella-vita-527" ? nonPizzaSubtotalPkr : subtotalPkr;
    if (autoPct > 0 && autoEligibleSubtotal >= autoMin) {
      const autoDisc = Math.min(
        autoEligibleSubtotal,
        Math.round((autoEligibleSubtotal * autoPct) / 100)
      );
      if (autoDisc > discountPkr) {
        discountPkr = autoDisc;
        appliedPromoCode = `${autoPct}% OFF (Rs. ${autoMin.toLocaleString()}+)`;
      }
    }

    const totalPkr = Math.max(
      0,
      subtotalPkr + deliveryFeePkr + packagingFeePkr - discountPkr
    );
    const restaurant = { id: restRow.id, name: restRow.name };
    const restaurantPhone = restRow.phone?.trim() || "";

    const seqRes = await client.query<{
      shop_code: string;
      order_seq: number;
    }>(
      `UPDATE restaurants
       SET shop_code = COALESCE(NULLIF(TRIM(shop_code), ''), $2),
           order_seq = COALESCE(order_seq, 0) + 1
       WHERE id = $1
       RETURNING shop_code, order_seq`,
      [restaurant.id, deriveShopCode(restaurant.name)]
    );

    const shopCode = (seqRes.rows[0]?.shop_code || deriveShopCode(restaurant.name))
      .trim()
      .toUpperCase();
    const orderSeq = seqRes.rows[0]?.order_seq ?? 1;
    const orderCode = formatShopOrderCode(shopCode, orderSeq);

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
        customer_lat,
        customer_lng,
        discount_pkr,
        promo_code,
        total_pkr,
        scheduled_for,
        payment_method,
        payment_tid,
        payment_proof_url,
        status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::timestamptz, $17, $18, $19, 'pending')
      RETURNING id`,
      [
        restaurant.id,
        customerSession?.customerId ?? null,
        orderCode,
        customerName,
        finalCustomerPhone,
        finalDeliveryAddress,
        notes,
        deliveryFeePkr,
        packagingFeePkr,
        distanceKm,
        customerLat,
        customerLng,
        discountPkr,
        appliedPromoCode,
        totalPkr,
        scheduledForIso,
        paymentMethod,
        finalPaymentTid,
        finalPaymentProof,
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

    // Auto-reward referrer with Rs. 150 promo code on referred friend's first order (only when Referral System is ON)
    let referrerReward: { phone: string; name: string; couponCode: string; rewardPkr: number } | null = null;
    const referralSystemOn = await isReferralEnabled();
    if (customerSession?.customerId && referralSystemOn) {
      const pendingRef = await client.query<{
        id: string;
        referrer_id: string;
        reward_pkr: number;
        referrer_phone: string;
        referrer_name: string;
      }>(
        `SELECT rf.id, rf.referrer_id, rf.reward_pkr, c.phone AS referrer_phone, c.name AS referrer_name
         FROM referrals rf
         INNER JOIN customers c ON c.id = rf.referrer_id
         WHERE rf.referee_id = $1 AND rf.status = 'pending'
         LIMIT 1`,
        [customerSession.customerId]
      );
      const refRow = pendingRef.rows[0];
      if (refRow) {
        const rewardCode = `WIN${refRow.reward_pkr}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
        await client.query(
          `INSERT INTO promo_codes (restaurant_id, code, discount_type, discount_value, min_order_pkr, is_active, max_uses, uses_count, owner_customer_id, expires_at)
           VALUES (NULL, $1, 'flat', $2, 500, TRUE, 1, 0, $3, NOW() + INTERVAL '45 days')`,
          [rewardCode, refRow.reward_pkr, refRow.referrer_id]
        );
        await client.query(
          `UPDATE referrals
           SET status = 'rewarded', referrer_coupon_code = $1, rewarded_at = NOW()
           WHERE id = $2`,
          [rewardCode, refRow.id]
        );
        referrerReward = {
          phone: refRow.referrer_phone,
          name: refRow.referrer_name,
          couponCode: rewardCode,
          rewardPkr: refRow.reward_pkr,
        };
      }
    }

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

    const placedAtPkt = new Date().toLocaleString("en-PK", {
      timeZone: "Asia/Karachi",
      day: "2-digit",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    const mapsPinUrl =
      customerLat !== null && customerLng !== null
        ? `https://maps.google.com/?q=${customerLat.toFixed(6)},${customerLng.toFixed(6)}`
        : null;

    const ownerLines = [
      `🔔 *NEW ORDER ALERT — Khaofox Official*`,
      `━━━━━━━━━━━━━━━━━━`,
      `*Order Code:* ${orderCode}`,
      `*Time (PKT):* ${placedAtPkt}`,
      `*Restaurant:* ${restaurant.name}`,
      `*Order Type:* ${
        orderType === "dine_in"
          ? "Dine-In Only (At Restaurant)"
          : orderType === "pickup"
          ? "Self-Pickup"
          : "Delivery"
      }${
        scheduledForIso
          ? ` (PRE-ORDER for ${new Date(scheduledForIso).toLocaleString("en-PK", {
              timeZone: "Asia/Karachi",
              day: "2-digit",
              month: "short",
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
            })})`
          : ""
      }`,
      ``,
      `👤 *Customer:* ${customerName}`,
      `📞 *Phone:* ${customerPhone}`,
      `📍 *Address:* ${deliveryAddress}${
        distanceKm !== null ? ` (~${distanceKm} km away)` : ""
      }`,
      ...(mapsPinUrl ? [`🗺️ *Live GPS Pin:* ${mapsPinUrl}`] : []),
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
      `✅ *Total (${
        paymentMethod === "easypaisa"
          ? "EasyPaisa"
          : paymentMethod === "jazzcash"
          ? "JazzCash"
          : "COD"
      }): Rs. ${totalPkr.toLocaleString()}*`,
      ...(paymentMethod !== "cod"
        ? [
            `💳 *Payment Proof:* ${
              finalPaymentTid ? `TID ${finalPaymentTid}` : ""
            }${finalPaymentTid && finalPaymentProof ? " • " : ""}${
              finalPaymentProof ? "Screenshot attached in Partner Dashboard" : ""
            }`,
          ]
        : []),
      `━━━━━━━━━━━━━━━━━━`,
      `⚡ Accept / Manage Order: ${partnerUrl}`,
    ];

    const customerMessage = [
      `Assalam-o-Alaikum ${customerName}!`,
      `Your Khaofox order *${orderCode}* from *${restaurant.name}* has been placed.`,
      `Total (${
        paymentMethod === "easypaisa"
          ? "EasyPaisa Transfer"
          : paymentMethod === "jazzcash"
          ? "JazzCash Transfer"
          : "Cash on Delivery"
      }): *Rs. ${totalPkr.toLocaleString()}*`,
      ...(finalPaymentTid ? [`TID: *${finalPaymentTid}*`] : []),
      ``,
      `📍 Track live status: ${trackUrl}`,
    ].join("\n");

    // Push real-time order alert to Partner Dashboard + sequential official WhatsApp automation
    // Priority: 1) Shop's registered WhatsApp number FIRST (with retry + DB audit), 2) Customer confirmation
    after(async () => {
      const activityJob = customerSession?.customerId
        ? logCustomerActivity({
            customerId: customerSession.customerId,
            eventType: "order_placed",
            restaurantName: restaurant.name,
            path: `/restaurants/${safeSlug}`,
            summary: `Placed Order ${orderCode} at ${restaurant.name} — Rs. ${totalPkr.toLocaleString()} (${resolvedItems
              .map((i) => `${i.quantity}x ${i.name}`)
              .join(", ")
              .slice(0, 220)})`,
            meta: {
              orderCode,
              totalPkr,
              paymentMethod,
              itemCount: resolvedItems.length,
            },
          })
        : Promise.resolve();

      const realtimeJob = publishPartnerOrderEvent({
        restaurantId: restaurant.id,
        orderId,
        orderCode,
        createdAt: new Date().toISOString(),
      }).catch(() => {});

      // 1. Priority: Official Khaofox WhatsApp Order Alert to shop's registered WhatsApp number
      if (restaurantPhone) {
        const ownerRes = await sendWhatsAppMessageWithRetry(
          restaurantPhone,
          ownerLines.join("\n"),
          2
        );
        if (ownerRes.ok) {
          await query(
            `UPDATE orders
             SET owner_wa_notified = TRUE, owner_wa_notified_at = NOW(), owner_wa_error = NULL
             WHERE id = $1`,
            [orderId]
          ).catch(() => {});
        } else {
          console.error(
            "[WhatsApp] Restaurant owner order alert failed:",
            ownerRes.error
          );
          await query(
            `UPDATE orders
             SET owner_wa_notified = FALSE, owner_wa_error = $2
             WHERE id = $1`,
            [orderId, (ownerRes.error ?? "Delivery failed").slice(0, 240)]
          ).catch(() => {});
        }

        // Brief spacing so single-session WhatsApp automation gateway handles bursts smoothly
        await new Promise((resolve) => setTimeout(resolve, 450));
      }

      // Customer WhatsApp notification is sent when the shop accepts the order (and on delivery)
      void customerMessage;

      // 3. Referral reward alert (if applicable)
      if (referrerReward && referrerReward.phone) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        const refMsg = [
          `🎉 *Congratulations ${referrerReward.name}!*`,
          `Your referred friend just placed their first Khaofox order!`,
          `Use your reward promo code *${referrerReward.couponCode}* to get *Rs. ${referrerReward.rewardPkr} OFF* on your next order (min Rs. 500).`,
        ].join("\n");
        await sendWhatsAppMessageWithRetry(referrerReward.phone, refMsg, 1);
      }

      await Promise.allSettled([realtimeJob, activityJob]);
    });

    return NextResponse.json(
      {
        ok: true,
        mode: "postgres",
        orderCode,
        subtotalPkr,
        deliveryFeePkr,
        packagingFeePkr,
        discountPkr,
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
