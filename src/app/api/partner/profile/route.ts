import { after, NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { invalidateMediaCache } from "@/lib/media-fetch";
import { publishRestaurantStatusChange } from "@/lib/realtime";
import { invalidateRestaurantCache } from "@/lib/restaurants";
import {
  computeEffectiveIsOpen,
  DEFAULT_CLOSING_TIME,
  DEFAULT_OPENING_TIME,
  isValidTimeHHMM,
  normalizeTimeHHMM,
} from "@/lib/store-hours";

interface ProfileRow {
  id: string;
  slug: string;
  name: string;
  phone: string;
  delivery_time_mins: number;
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
  busy_mode: boolean | null;
  busy_extra_mins: number | null;
  is_open: boolean;
  opening_time: string | null;
  closing_time: string | null;
  last_order_time: string | null;
  enforce_schedule: boolean | null;
  offer_text: string | null;
  logo_url: string | null;
  banner_url: string | null;
  full_address: string | null;
  latitude: number | null;
  longitude: number | null;
  area_name: string;
  area_slug: string;
  online_payment_allowed: boolean | null;
  online_payment_enabled: boolean | null;
  easypaisa_number: string | null;
  easypaisa_title: string | null;
  jazzcash_number: string | null;
  jazzcash_title: string | null;
  updated_at: string;
}

const SAFE_IMAGE_DATA_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE_DATA_LEN = 1_100_000; // ~800KB binary

function isValidImageUrl(value: unknown): value is string | null {
  if (value === null || value === "") return true;
  if (typeof value !== "string") return false;
  if (value.startsWith("/")) return value.length <= 300;
  if (value.startsWith("data:image/")) {
    return value.length <= MAX_IMAGE_DATA_LEN && SAFE_IMAGE_DATA_RE.test(value);
  }
  return false;
}

interface StatusReturningRow {
  id: string;
  slug: string;
  is_open: boolean;
  opening_time: string | null;
  closing_time: string | null;
  last_order_time: string | null;
  enforce_schedule: boolean | null;
  busy_mode: boolean | null;
  busy_extra_mins: number | null;
  delivery_enabled: boolean | null;
  pickup_enabled: boolean | null;
  updated_at: string;
}

const STATUS_RETURNING_COLS = `id, slug, is_open, opening_time, closing_time, last_order_time, enforce_schedule, busy_mode, busy_extra_mins, delivery_enabled, pickup_enabled, updated_at::text AS updated_at`;

function broadcastStatusRow(
  row: StatusReturningRow | undefined,
  fallbackSlug: string
) {
  if (!row) return undefined;
  const openingTime = normalizeTimeHHMM(row.opening_time, DEFAULT_OPENING_TIME);
  const closingTime = normalizeTimeHHMM(row.closing_time, DEFAULT_CLOSING_TIME);
  const lastOrderTime = row.last_order_time
    ? normalizeTimeHHMM(row.last_order_time, "") || null
    : null;
  const manualIsOpen = row.is_open ?? true;
  const enforceSchedule = Boolean(row.enforce_schedule);
  const busyMode = Boolean(row.busy_mode);
  const busyExtraMins = row.busy_extra_mins ?? 15;
  const deliveryEnabled = row.delivery_enabled ?? true;
  const pickupEnabled = row.pickup_enabled ?? true;
  const isOpen = computeEffectiveIsOpen({
    manualIsOpen,
    openingTime,
    closingTime,
    lastOrderTime,
    enforceSchedule,
  });

  invalidateRestaurantCache(row.slug || fallbackSlug);

  // Run PostgreSQL pg_notify in background after HTTP response is sent (saves a full DB roundtrip!)
  after(async () => {
    await publishRestaurantStatusChange({
      id: row.id,
      slug: row.slug || fallbackSlug,
      manualIsOpen,
      isOpen,
      openingTime,
      closingTime,
      enforceSchedule,
      busyMode,
      busyExtraMins,
      deliveryEnabled,
      pickupEnabled,
      updatedAt: row.updated_at,
    });
  });

  return {
    manualIsOpen,
    isOpen,
    openingTime,
    closingTime,
    enforceSchedule,
    busyMode,
    busyExtraMins,
    deliveryEnabled,
    pickupEnabled,
  };
}

export async function GET() {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await query<ProfileRow>(
      `SELECT
        r.id,
        r.slug,
        r.name,
        r.phone,
        r.delivery_time_mins,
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
        r.busy_mode,
        r.busy_extra_mins,
        r.is_open,
        r.opening_time,
        r.closing_time,
        r.last_order_time,
        r.enforce_schedule,
        COALESCE(r.auto_discount_percent, 0) AS auto_discount_percent,
        COALESCE(r.auto_discount_min_pkr, 0) AS auto_discount_min_pkr,
        COALESCE(r.dine_in_deal_enabled, FALSE) AS dine_in_deal_enabled,
        r.dine_in_deal_title,
        r.dine_in_deal_expires_at::text AS dine_in_deal_expires_at,
        r.offer_text,
        CASE
          WHEN r.logo_url IS NULL OR r.logo_url = '' THEN NULL
          WHEN r.logo_url LIKE 'data:%' THEN '/api/media/restaurant/' || r.slug || '?type=logo'
          ELSE r.logo_url
        END AS logo_url,
        CASE
          WHEN r.banner_url IS NULL OR r.banner_url = '' THEN NULL
          WHEN r.banner_url LIKE 'data:%' THEN '/api/media/restaurant/' || r.slug || '?type=banner'
          ELSE r.banner_url
        END AS banner_url,
        r.full_address,
        r.latitude,
        r.longitude,
        a.name AS area_name,
        a.slug AS area_slug,
        COALESCE(r.online_payment_allowed, FALSE) AS online_payment_allowed,
        COALESCE(r.online_payment_enabled, FALSE) AS online_payment_enabled,
        r.easypaisa_number,
        r.easypaisa_title,
        r.jazzcash_number,
        r.jazzcash_title,
        r.updated_at::text AS updated_at
      FROM restaurants r
      INNER JOIN areas a ON a.id = r.area_id
      WHERE r.id = $1
      LIMIT 1`,
      [session.restaurantId]
    );

    const row = result.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
    }

    const openingTime = normalizeTimeHHMM(row.opening_time, DEFAULT_OPENING_TIME);
    const closingTime = normalizeTimeHHMM(row.closing_time, DEFAULT_CLOSING_TIME);
    const manualIsOpen = row.is_open ?? true;
    const enforceSchedule = Boolean(row.enforce_schedule);

    return NextResponse.json({
      profile: {
        name: row.name,
        phone: row.phone,
        deliveryTimeMins: row.delivery_time_mins,
        deliveryFeePkr: row.delivery_fee_pkr ?? 0,
        minOrderPkr: row.min_order_pkr ?? 0,
        freeDeliveryMinPkr: row.free_delivery_min_pkr ?? 0,
        distancePricingEnabled: Boolean(row.distance_pricing_enabled),
        baseDeliveryKm: Number(row.base_delivery_km ?? 3),
        perKmFeePkr: row.per_km_fee_pkr ?? 0,
        maxDeliveryKm: Number(row.max_delivery_km ?? 0),
        deliveryEnabled: row.delivery_enabled ?? true,
        pickupEnabled: row.pickup_enabled ?? true,
        packagingFeePkr: row.packaging_fee_pkr ?? 0,
        busyMode: Boolean(row.busy_mode),
        busyExtraMins: row.busy_extra_mins ?? 15,
        isOpen: manualIsOpen,
        effectiveIsOpen: computeEffectiveIsOpen({
          manualIsOpen,
          openingTime,
          closingTime,
          lastOrderTime: row.last_order_time ? normalizeTimeHHMM(row.last_order_time, "") || null : null,
          enforceSchedule,
        }),
        openingTime,
        closingTime,
        lastOrderTime: row.last_order_time ? normalizeTimeHHMM(row.last_order_time, "") || null : null,
        enforceSchedule,
        autoDiscountPercent: Number((row as { auto_discount_percent?: number }).auto_discount_percent ?? 0),
        autoDiscountMinPkr: Number((row as { auto_discount_min_pkr?: number }).auto_discount_min_pkr ?? 0),
        dineInDealEnabled: Boolean((row as { dine_in_deal_enabled?: boolean }).dine_in_deal_enabled),
        dineInDealTitle: (row as { dine_in_deal_title?: string | null }).dine_in_deal_title ?? null,
        dineInDealExpiresAt: (row as { dine_in_deal_expires_at?: string | null }).dine_in_deal_expires_at ?? null,
        offerText: row.offer_text,
        logoUrl: row.logo_url,
        bannerUrl: row.banner_url,
        fullAddress: row.full_address ?? "",
        latitude: row.latitude ?? null,
        longitude: row.longitude ?? null,
        areaName: row.area_name,
        areaSlug: row.area_slug,
        onlinePaymentAllowed: Boolean(row.online_payment_allowed),
        onlinePaymentEnabled: Boolean(
          row.online_payment_allowed && row.online_payment_enabled
        ),
        easypaisaNumber: row.easypaisa_number ?? "",
        easypaisaTitle: row.easypaisa_title ?? "",
        jazzcashNumber: row.jazzcash_number ?? "",
        jazzcashTitle: row.jazzcash_title ?? "",
      },
      mode: "postgres",
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load profile." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    phone?: unknown;
    deliveryTimeMins?: unknown;
    deliveryFeePkr?: unknown;
    minOrderPkr?: unknown;
    freeDeliveryMinPkr?: unknown;
    distancePricingEnabled?: unknown;
    baseDeliveryKm?: unknown;
    perKmFeePkr?: unknown;
    maxDeliveryKm?: unknown;
    deliveryEnabled?: unknown;
    pickupEnabled?: unknown;
    packagingFeePkr?: unknown;
    busyMode?: unknown;
    busyExtraMins?: unknown;
    isOpen?: unknown;
    openingTime?: unknown;
    closingTime?: unknown;
    lastOrderTime?: unknown;
    enforceSchedule?: unknown;
    autoDiscountPercent?: unknown;
    autoDiscountMinPkr?: unknown;
    dineInDealEnabled?: unknown;
    dineInDealTitle?: unknown;
    dineInDealDays?: unknown;
    offerText?: unknown;
    logoUrl?: unknown;
    bannerUrl?: unknown;
    fullAddress?: unknown;
    latitude?: unknown;
    longitude?: unknown;
    onlinePaymentEnabled?: unknown;
    easypaisaNumber?: unknown;
    easypaisaTitle?: unknown;
    jazzcashNumber?: unknown;
    jazzcashTitle?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Fast path 1: Instant Store Open/Close toggle (single DB roundtrip)
  if (
    typeof body.isOpen === "boolean" &&
    body.phone === undefined &&
    body.logoUrl === undefined &&
    body.openingTime === undefined &&
    body.closingTime === undefined &&
    body.busyMode === undefined
  ) {
    const res = await query<StatusReturningRow>(
      `UPDATE restaurants SET is_open = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING ${STATUS_RETURNING_COLS}`,
      [body.isOpen, session.restaurantId]
    );
    const status = broadcastStatusRow(res.rows[0], session.restaurantSlug);
    return NextResponse.json({
      ok: true,
      isOpen: body.isOpen,
      effectiveIsOpen: status?.isOpen ?? body.isOpen,
    });
  }

  // Fast path 1B: Instant Busy Mode toggle (+15 / +30 / +45 mins, single DB roundtrip)
  if (
    body.phone === undefined &&
    body.logoUrl === undefined &&
    body.openingTime === undefined &&
    body.closingTime === undefined &&
    (typeof body.busyMode === "boolean" || body.busyExtraMins !== undefined)
  ) {
    const busyMode = typeof body.busyMode === "boolean" ? body.busyMode : undefined;
    const busyExtraMins =
      typeof body.busyExtraMins === "number" &&
      Number.isInteger(body.busyExtraMins) &&
      body.busyExtraMins >= 0 &&
      body.busyExtraMins <= 90
        ? body.busyExtraMins
        : undefined;

    const updates: string[] = [];
    const values: unknown[] = [];
    if (busyMode !== undefined) {
      values.push(busyMode);
      updates.push(`busy_mode = $${values.length}`);
    }
    if (busyExtraMins !== undefined) {
      values.push(busyExtraMins);
      updates.push(`busy_extra_mins = $${values.length}`);
    }
    let statusRow: StatusReturningRow | undefined;
    if (updates.length > 0) {
      values.push(session.restaurantId);
      const res = await query<StatusReturningRow>(
        `UPDATE restaurants SET ${updates.join(", ")}, updated_at = NOW()
         WHERE id = $${values.length}
         RETURNING ${STATUS_RETURNING_COLS}`,
        values
      );
      statusRow = res.rows[0];
    }
    const status = broadcastStatusRow(statusRow, session.restaurantSlug);
    return NextResponse.json({ ok: true, status });
  }

  // Fast path 2: Quick Store Timings update (single DB roundtrip)
  if (
    body.phone === undefined &&
    body.logoUrl === undefined &&
    (body.openingTime !== undefined ||
      body.closingTime !== undefined ||
      body.lastOrderTime !== undefined ||
      body.enforceSchedule !== undefined)
  ) {
    const rawLastOrder =
      typeof body.lastOrderTime === "string" ? body.lastOrderTime.trim() : null;
    if (
      (body.openingTime !== undefined && !isValidTimeHHMM(body.openingTime)) ||
      (body.closingTime !== undefined && !isValidTimeHHMM(body.closingTime)) ||
      (rawLastOrder !== null &&
        rawLastOrder.length > 0 &&
        !isValidTimeHHMM(rawLastOrder))
    ) {
      return NextResponse.json(
        { error: "Please provide valid opening, closing, and last order times (HH:MM)." },
        { status: 400 }
      );
    }

    const updates: string[] = [];
    const values: unknown[] = [];

    if (typeof body.openingTime === "string") {
      values.push(body.openingTime.trim());
      updates.push(`opening_time = $${values.length}`);
    }
    if (typeof body.closingTime === "string") {
      values.push(body.closingTime.trim());
      updates.push(`closing_time = $${values.length}`);
    }
    if (body.lastOrderTime !== undefined) {
      values.push(rawLastOrder && rawLastOrder.length > 0 ? rawLastOrder : null);
      updates.push(`last_order_time = $${values.length}`);
    }
    if (typeof body.enforceSchedule === "boolean") {
      values.push(body.enforceSchedule);
      updates.push(`enforce_schedule = $${values.length}`);
    }
    if (typeof body.isOpen === "boolean") {
      values.push(body.isOpen);
      updates.push(`is_open = $${values.length}`);
    }

    values.push(session.restaurantId);
    const res = await query<StatusReturningRow>(
      `UPDATE restaurants SET ${updates.join(", ")}, updated_at = NOW()
       WHERE id = $${values.length}
       RETURNING ${STATUS_RETURNING_COLS}`,
      values
    );

    const status = broadcastStatusRow(res.rows[0], session.restaurantSlug);
    return NextResponse.json({ ok: true, status });
  }

  // Fast path 3: Self-Service Store Offers (Auto-Discount & Timed Dine-In Deal)
  if (
    body.phone === undefined &&
    body.logoUrl === undefined &&
    (body.autoDiscountPercent !== undefined ||
      body.autoDiscountMinPkr !== undefined ||
      body.dineInDealEnabled !== undefined ||
      body.dineInDealTitle !== undefined ||
      body.dineInDealDays !== undefined)
  ) {
    const pct =
      typeof body.autoDiscountPercent === "number" &&
      Number.isFinite(body.autoDiscountPercent)
        ? Math.max(0, Math.min(50, Math.round(body.autoDiscountPercent)))
        : undefined;
    const minPkr =
      typeof body.autoDiscountMinPkr === "number" &&
      Number.isFinite(body.autoDiscountMinPkr)
        ? Math.max(0, Math.min(20_000, Math.round(body.autoDiscountMinPkr)))
        : undefined;
    const dealEnabled =
      typeof body.dineInDealEnabled === "boolean"
        ? body.dineInDealEnabled
        : undefined;
    const dealTitle =
      typeof body.dineInDealTitle === "string"
        ? body.dineInDealTitle.trim().slice(0, 140) || null
        : undefined;
    const dealDays =
      typeof body.dineInDealDays === "number" &&
      [0, 1, 3, 7].includes(body.dineInDealDays)
        ? body.dineInDealDays
        : undefined;

    const updates: string[] = [];
    const values: unknown[] = [];

    if (pct !== undefined) {
      values.push(pct);
      updates.push(`auto_discount_percent = $${values.length}`);
    }
    if (minPkr !== undefined) {
      values.push(minPkr);
      updates.push(`auto_discount_min_pkr = $${values.length}`);
    }
    if (dealEnabled !== undefined) {
      values.push(dealEnabled);
      updates.push(`dine_in_deal_enabled = $${values.length}`);
      if (!dealEnabled) {
        updates.push(`dine_in_deal_expires_at = NULL`);
      }
    }
    if (dealTitle !== undefined) {
      values.push(dealTitle);
      updates.push(`dine_in_deal_title = $${values.length}`);
    }
    if (dealDays !== undefined) {
      if (dealDays === 0) {
        updates.push(`dine_in_deal_enabled = FALSE, dine_in_deal_expires_at = NULL`);
      } else {
        values.push(dealDays);
        updates.push(
          `dine_in_deal_enabled = TRUE, dine_in_deal_expires_at = NOW() + make_interval(days => $${values.length})`
        );
      }
    }

    if (updates.length > 0) {
      values.push(session.restaurantId);
      const res = await query<{
        auto_discount_percent: number;
        auto_discount_min_pkr: number;
        dine_in_deal_enabled: boolean;
        dine_in_deal_title: string | null;
        dine_in_deal_expires_at: string | null;
      }>(
        `UPDATE restaurants
         SET ${updates.join(", ")}, updated_at = NOW()
         WHERE id = $${values.length}
         RETURNING auto_discount_percent, auto_discount_min_pkr,
                   dine_in_deal_enabled, dine_in_deal_title,
                   dine_in_deal_expires_at::text AS dine_in_deal_expires_at`,
        values
      );
      invalidateRestaurantCache(session.restaurantSlug);
      const r = res.rows[0];
      return NextResponse.json({
        ok: true,
        offers: r
          ? {
              autoDiscountPercent: r.auto_discount_percent,
              autoDiscountMinPkr: r.auto_discount_min_pkr,
              dineInDealEnabled: r.dine_in_deal_enabled,
              dineInDealTitle: r.dine_in_deal_title,
              dineInDealExpiresAt: r.dine_in_deal_expires_at,
            }
          : null,
      });
    }
  }

  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const offerText =
    typeof body.offerText === "string" && body.offerText.trim().length > 0
      ? body.offerText.trim().slice(0, 120)
      : null;
  const deliveryTimeMins =
    typeof body.deliveryTimeMins === "number" &&
    Number.isInteger(body.deliveryTimeMins) &&
    body.deliveryTimeMins >= 10 &&
    body.deliveryTimeMins <= 120
      ? body.deliveryTimeMins
      : 30;
  const deliveryFeePkr =
    typeof body.deliveryFeePkr === "number" &&
    Number.isInteger(body.deliveryFeePkr) &&
    body.deliveryFeePkr >= 0 &&
    body.deliveryFeePkr <= 2000
      ? body.deliveryFeePkr
      : 0;
  const minOrderPkr =
    typeof body.minOrderPkr === "number" &&
    Number.isInteger(body.minOrderPkr) &&
    body.minOrderPkr >= 0 &&
    body.minOrderPkr <= 20000
      ? body.minOrderPkr
      : 0;
  const freeDeliveryMinPkr =
    typeof body.freeDeliveryMinPkr === "number" &&
    Number.isInteger(body.freeDeliveryMinPkr) &&
    body.freeDeliveryMinPkr >= 0 &&
    body.freeDeliveryMinPkr <= 50000
      ? body.freeDeliveryMinPkr
      : 0;
  const distancePricingEnabled = Boolean(body.distancePricingEnabled);
  const baseDeliveryKm =
    typeof body.baseDeliveryKm === "number" &&
    Number.isFinite(body.baseDeliveryKm) &&
    body.baseDeliveryKm >= 0 &&
    body.baseDeliveryKm <= 50
      ? Number(body.baseDeliveryKm.toFixed(1))
      : 3;
  const perKmFeePkr =
    typeof body.perKmFeePkr === "number" &&
    Number.isInteger(body.perKmFeePkr) &&
    body.perKmFeePkr >= 0 &&
    body.perKmFeePkr <= 500
      ? body.perKmFeePkr
      : 0;
  const maxDeliveryKm =
    typeof body.maxDeliveryKm === "number" &&
    Number.isFinite(body.maxDeliveryKm) &&
    body.maxDeliveryKm >= 0 &&
    body.maxDeliveryKm <= 100
      ? Number(body.maxDeliveryKm.toFixed(1))
      : 0;
  const deliveryEnabled =
    typeof body.deliveryEnabled === "boolean" ? body.deliveryEnabled : true;
  const pickupEnabled =
    typeof body.pickupEnabled === "boolean" ? body.pickupEnabled : true;
  if (!deliveryEnabled && !pickupEnabled) {
    return NextResponse.json(
      { error: "At least one order mode (Delivery or Self-Pickup) must remain enabled." },
      { status: 400 }
    );
  }
  const packagingFeePkr =
    typeof body.packagingFeePkr === "number" &&
    Number.isInteger(body.packagingFeePkr) &&
    body.packagingFeePkr >= 0 &&
    body.packagingFeePkr <= 500
      ? body.packagingFeePkr
      : 0;
  const busyMode = typeof body.busyMode === "boolean" ? body.busyMode : false;
  const busyExtraMins =
    typeof body.busyExtraMins === "number" &&
    Number.isInteger(body.busyExtraMins) &&
    body.busyExtraMins >= 0 &&
    body.busyExtraMins <= 90
      ? body.busyExtraMins
      : 15;
  const isOpen = typeof body.isOpen === "boolean" ? body.isOpen : true;
  const openingTime = normalizeTimeHHMM(body.openingTime, DEFAULT_OPENING_TIME);
  const closingTime = normalizeTimeHHMM(body.closingTime, DEFAULT_CLOSING_TIME);
  const enforceSchedule =
    typeof body.enforceSchedule === "boolean" ? body.enforceSchedule : false;

  if (phone.length < 7 || phone.length > 30) {
    return NextResponse.json(
      { error: "Please enter a valid phone number." },
      { status: 400 }
    );
  }

  if (!isValidImageUrl(body.logoUrl) || !isValidImageUrl(body.bannerUrl)) {
    return NextResponse.json(
      { error: "Logo and banner must be valid PNG/JPG/WebP images (under 800KB)." },
      { status: 400 }
    );
  }

  const logoUrl = body.logoUrl ? body.logoUrl : null;
  const bannerUrl = body.bannerUrl ? body.bannerUrl : null;
  const fullAddress =
    typeof body.fullAddress === "string" && body.fullAddress.trim().length > 0
      ? body.fullAddress.trim().slice(0, 400)
      : null;
  const latitude =
    typeof body.latitude === "number" &&
    Number.isFinite(body.latitude) &&
    body.latitude >= -90 &&
    body.latitude <= 90
      ? Number(body.latitude.toFixed(6))
      : null;
  const longitude =
    typeof body.longitude === "number" &&
    Number.isFinite(body.longitude) &&
    body.longitude >= -180 &&
    body.longitude <= 180
      ? Number(body.longitude.toFixed(6))
      : null;

  const onlinePaymentEnabled = Boolean(body.onlinePaymentEnabled);
  const easypaisaNumber =
    typeof body.easypaisaNumber === "string" && body.easypaisaNumber.trim().length > 0
      ? body.easypaisaNumber.trim().slice(0, 30)
      : null;
  const easypaisaTitle =
    typeof body.easypaisaTitle === "string" && body.easypaisaTitle.trim().length > 0
      ? body.easypaisaTitle.trim().slice(0, 80)
      : null;
  const jazzcashNumber =
    typeof body.jazzcashNumber === "string" && body.jazzcashNumber.trim().length > 0
      ? body.jazzcashNumber.trim().slice(0, 30)
      : null;
  const jazzcashTitle =
    typeof body.jazzcashTitle === "string" && body.jazzcashTitle.trim().length > 0
      ? body.jazzcashTitle.trim().slice(0, 80)
      : null;

  if (onlinePaymentEnabled && !easypaisaNumber && !jazzcashNumber) {
    return NextResponse.json(
      {
        error:
          "Please enter at least one EasyPaisa or JazzCash account number to enable online payments.",
      },
      { status: 400 }
    );
  }

  try {
    const updateRes = await query<StatusReturningRow>(
      `UPDATE restaurants
       SET phone = $1,
           delivery_time_mins = $2,
           delivery_fee_pkr = $3,
           min_order_pkr = $4,
           is_open = $5,
           opening_time = $6,
           closing_time = $7,
           enforce_schedule = $8,
           offer_text = $9,
           logo_url = CASE WHEN $10::text LIKE '/api/media/%' THEN logo_url ELSE $10 END,
           banner_url = CASE WHEN $11::text LIKE '/api/media/%' THEN banner_url ELSE $11 END,
           full_address = COALESCE($12, full_address),
           latitude = COALESCE($13, latitude),
           longitude = COALESCE($14, longitude),
           free_delivery_min_pkr = $15,
           distance_pricing_enabled = $16,
           base_delivery_km = $17,
           per_km_fee_pkr = $18,
           max_delivery_km = $19,
           delivery_enabled = $20,
           pickup_enabled = $21,
           packaging_fee_pkr = $22,
           busy_mode = $23,
           busy_extra_mins = $24,
           online_payment_enabled = CASE WHEN COALESCE(online_payment_allowed, FALSE) THEN $25 ELSE FALSE END,
           easypaisa_number = CASE WHEN COALESCE(online_payment_allowed, FALSE) THEN $26 ELSE easypaisa_number END,
           easypaisa_title = CASE WHEN COALESCE(online_payment_allowed, FALSE) THEN $27 ELSE easypaisa_title END,
           jazzcash_number = CASE WHEN COALESCE(online_payment_allowed, FALSE) THEN $28 ELSE jazzcash_number END,
           jazzcash_title = CASE WHEN COALESCE(online_payment_allowed, FALSE) THEN $29 ELSE jazzcash_title END,
           updated_at = NOW()
       WHERE id = $30
       RETURNING ${STATUS_RETURNING_COLS}`,
      [
        phone,
        deliveryTimeMins,
        deliveryFeePkr,
        minOrderPkr,
        isOpen,
        openingTime,
        closingTime,
        enforceSchedule,
        offerText,
        logoUrl,
        bannerUrl,
        fullAddress,
        latitude,
        longitude,
        freeDeliveryMinPkr,
        distancePricingEnabled,
        baseDeliveryKm,
        perKmFeePkr,
        maxDeliveryKm,
        deliveryEnabled,
        pickupEnabled,
        packagingFeePkr,
        busyMode,
        busyExtraMins,
        onlinePaymentEnabled,
        easypaisaNumber,
        easypaisaTitle,
        jazzcashNumber,
        jazzcashTitle,
        session.restaurantId,
      ]
    );

    if (logoUrl === null || !logoUrl.startsWith("/api/media/")) {
      invalidateMediaCache(`restaurant:${session.restaurantSlug.toLowerCase()}:logo`);
    }
    if (bannerUrl === null || !bannerUrl.startsWith("/api/media/")) {
      invalidateMediaCache(`restaurant:${session.restaurantSlug.toLowerCase()}:banner`);
    }

    const status = broadcastStatusRow(
      updateRes.rows[0],
      session.restaurantSlug
    );
    return NextResponse.json({ ok: true, mode: "postgres", status });
  } catch {
    return NextResponse.json(
      { error: "Could not save restaurant settings." },
      { status: 500 }
    );
  }
}
