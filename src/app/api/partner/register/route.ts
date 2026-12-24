import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  hashPassword,
  PARTNER_COOKIE_NAME,
  signSessionToken,
} from "@/lib/auth";
import { getPool } from "@/lib/db";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizeWhatsAppPhone } from "@/lib/whatsapp";

const ALLOWED_AREAS: Record<string, string> = {
  sohawa: "Sohawa",
  "gujar-khan": "Gujar Khan",
  "dhok-amb": "Dhok Amb",
  jhelum: "Jhelum",
  chakwal: "Chakwal",
  dina: "Dina",
};

interface RegisterBody {
  restaurantName?: unknown;
  areaSlug?: unknown;
  fullAddress?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  phone?: unknown;
  deliveryTimeMins?: unknown;
  email?: unknown;
  password?: unknown;
}

function toSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const suffix = crypto.randomInt(100, 999);
  return `${base || "kitchen"}-${suffix}`;
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    `register:partner:${getClientIp(request)}`,
    6,
    30 * 60_000
  );
  if (limited) return limited;

  let body: RegisterBody;
  try {
    body = (await request.json()) as RegisterBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const restaurantName =
    typeof body.restaurantName === "string" ? body.restaurantName.trim() : "";
  const areaSlug =
    typeof body.areaSlug === "string" ? body.areaSlug.trim().toLowerCase() : "";
  const fullAddress =
    typeof body.fullAddress === "string" ? body.fullAddress.trim() : "";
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
  const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
  const normalizedPhone = normalizeWhatsAppPhone(rawPhone);
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const deliveryTimeMins =
    typeof body.deliveryTimeMins === "number" &&
    Number.isInteger(body.deliveryTimeMins) &&
    body.deliveryTimeMins >= 10 &&
    body.deliveryTimeMins <= 120
      ? body.deliveryTimeMins
      : 30;

  if (
    restaurantName.length < 2 ||
    restaurantName.length > 150 ||
    !(areaSlug in ALLOWED_AREAS) ||
    fullAddress.length < 5 ||
    fullAddress.length > 400 ||
    normalizedPhone.length < 10 ||
    normalizedPhone.length > 15 ||
    !email.includes("@") ||
    email.length > 255 ||
    password.length < 8 ||
    password.length > 200
  ) {
    return NextResponse.json(
      {
        error:
          "Please fill all fields validly (address min 5 chars, password min 8 chars).",
      },
      { status: 400 }
    );
  }

  const slug = toSlug(restaurantName);
  const passwordHash = hashPassword(password);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Require an unconsumed verified WhatsApp OTP within the last 20 minutes
    const otpCheck = await client.query<{ id: string }>(
      `SELECT id
       FROM otp_verifications
       WHERE channel = 'whatsapp'
         AND target = $1
         AND verified_at IS NOT NULL
         AND consumed_at IS NULL
         AND verified_at > NOW() - INTERVAL '20 minutes'
       ORDER BY verified_at DESC
       LIMIT 1
       FOR UPDATE`,
      [normalizedPhone]
    );
    if (otpCheck.rows.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Please verify your WhatsApp number with the 4-digit OTP first." },
        { status: 401 }
      );
    }

    const areaName = ALLOWED_AREAS[areaSlug] ?? "Sohawa";
    const areaResult = await client.query<{ id: string }>(
      `INSERT INTO areas (name, slug)
       VALUES ($1, $2)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [areaName, areaSlug]
    );
    const areaId = areaResult.rows[0].id;

    const existingEmail = await client.query<{ id: string }>(
      `SELECT id FROM restaurant_users WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );
    if (existingEmail.rows.length > 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const restaurantResult = await client.query<{ id: string }>(
      `INSERT INTO restaurants (area_id, name, slug, phone, full_address, latitude, longitude, delivery_time_mins, rating, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0.0, FALSE)
       RETURNING id`,
      [
        areaId,
        restaurantName,
        slug,
        normalizedPhone,
        fullAddress,
        latitude,
        longitude,
        deliveryTimeMins,
      ]
    );
    const restaurantId = restaurantResult.rows[0].id;

    const userResult = await client.query<{ id: string }>(
      `INSERT INTO restaurant_users (restaurant_id, email, password_hash, role)
       VALUES ($1, $2, $3, 'owner')
       RETURNING id`,
      [restaurantId, email, passwordHash]
    );

    await client.query(
      `UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1`,
      [otpCheck.rows[0].id]
    );

    await client.query("COMMIT");

    const token = signSessionToken({
      userId: userResult.rows[0].id,
      restaurantId,
      restaurantName,
      restaurantSlug: slug,
      email,
      role: "owner",
    });

    const response = NextResponse.json({ ok: true }, { status: 201 });
    response.cookies.set(PARTNER_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Could not register restaurant. Please try again." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
