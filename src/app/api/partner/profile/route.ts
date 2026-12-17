import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";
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
  is_open: boolean;
  opening_time: string | null;
  closing_time: string | null;
  enforce_schedule: boolean | null;
  offer_text: string | null;
  logo_url: string | null;
  banner_url: string | null;
  full_address: string | null;
  latitude: number | null;
  longitude: number | null;
  area_name: string;
  area_slug: string;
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

async function broadcastCurrentStatus(restaurantId: string, fallbackSlug: string) {
  const res = await query<{
    id: string;
    slug: string;
    is_open: boolean;
    opening_time: string | null;
    closing_time: string | null;
    enforce_schedule: boolean | null;
    updated_at: string;
  }>(
    `SELECT id, slug, is_open, opening_time, closing_time, enforce_schedule, updated_at::text AS updated_at
     FROM restaurants
     WHERE id = $1
     LIMIT 1`,
    [restaurantId]
  );

  const row = res.rows[0];
  if (!row) return;
  const openingTime = normalizeTimeHHMM(row.opening_time, DEFAULT_OPENING_TIME);
  const closingTime = normalizeTimeHHMM(row.closing_time, DEFAULT_CLOSING_TIME);
  const manualIsOpen = row.is_open ?? true;
  const enforceSchedule = Boolean(row.enforce_schedule);
  const isOpen = computeEffectiveIsOpen({
    manualIsOpen,
    openingTime,
    closingTime,
    enforceSchedule,
  });

  invalidateRestaurantCache(row.slug || fallbackSlug);
  await publishRestaurantStatusChange({
    id: row.id,
    slug: row.slug || fallbackSlug,
    manualIsOpen,
    isOpen,
    openingTime,
    closingTime,
    enforceSchedule,
    updatedAt: row.updated_at,
  });

  return { manualIsOpen, isOpen, openingTime, closingTime, enforceSchedule };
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
        r.is_open,
        r.opening_time,
        r.closing_time,
        r.enforce_schedule,
        r.offer_text,
        r.logo_url,
        r.banner_url,
        r.full_address,
        r.latitude,
        r.longitude,
        a.name AS area_name,
        a.slug AS area_slug,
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
        isOpen: manualIsOpen,
        effectiveIsOpen: computeEffectiveIsOpen({
          manualIsOpen,
          openingTime,
          closingTime,
          enforceSchedule,
        }),
        openingTime,
        closingTime,
        enforceSchedule,
        offerText: row.offer_text,
        logoUrl: row.logo_url,
        bannerUrl: row.banner_url,
        fullAddress: row.full_address ?? "",
        latitude: row.latitude ?? null,
        longitude: row.longitude ?? null,
        areaName: row.area_name,
        areaSlug: row.area_slug,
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
    isOpen?: unknown;
    openingTime?: unknown;
    closingTime?: unknown;
    enforceSchedule?: unknown;
    offerText?: unknown;
    logoUrl?: unknown;
    bannerUrl?: unknown;
    fullAddress?: unknown;
    latitude?: unknown;
    longitude?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Fast path 1: Instant Store Open/Close toggle
  if (
    typeof body.isOpen === "boolean" &&
    body.phone === undefined &&
    body.logoUrl === undefined &&
    body.openingTime === undefined &&
    body.closingTime === undefined
  ) {
    await query(
      `UPDATE restaurants SET is_open = $1, updated_at = NOW() WHERE id = $2`,
      [body.isOpen, session.restaurantId]
    );
    const status = await broadcastCurrentStatus(
      session.restaurantId,
      session.restaurantSlug
    );
    return NextResponse.json({
      ok: true,
      isOpen: body.isOpen,
      effectiveIsOpen: status?.isOpen ?? body.isOpen,
    });
  }

  // Fast path 2: Quick Store Timings update (openingTime / closingTime / enforceSchedule)
  if (
    body.phone === undefined &&
    body.logoUrl === undefined &&
    (body.openingTime !== undefined ||
      body.closingTime !== undefined ||
      body.enforceSchedule !== undefined)
  ) {
    if (
      (body.openingTime !== undefined && !isValidTimeHHMM(body.openingTime)) ||
      (body.closingTime !== undefined && !isValidTimeHHMM(body.closingTime))
    ) {
      return NextResponse.json(
        { error: "Please provide valid opening and closing times (HH:MM)." },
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
    if (typeof body.enforceSchedule === "boolean") {
      values.push(body.enforceSchedule);
      updates.push(`enforce_schedule = $${values.length}`);
    }
    if (typeof body.isOpen === "boolean") {
      values.push(body.isOpen);
      updates.push(`is_open = $${values.length}`);
    }

    values.push(session.restaurantId);
    await query(
      `UPDATE restaurants SET ${updates.join(", ")}, updated_at = NOW() WHERE id = $${values.length}`,
      values
    );

    const status = await broadcastCurrentStatus(
      session.restaurantId,
      session.restaurantSlug
    );
    return NextResponse.json({ ok: true, status });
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

  try {
    await query(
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
           logo_url = $10,
           banner_url = $11,
           full_address = COALESCE($12, full_address),
           latitude = COALESCE($13, latitude),
           longitude = COALESCE($14, longitude),
           updated_at = NOW()
       WHERE id = $15`,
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
        session.restaurantId,
      ]
    );

    const status = await broadcastCurrentStatus(
      session.restaurantId,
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
