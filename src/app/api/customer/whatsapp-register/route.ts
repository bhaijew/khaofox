import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { CUSTOMER_COOKIE_NAME, signCustomerToken } from "@/lib/customer-auth";
import { getPool } from "@/lib/db";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  applyReferralCodeToCustomer,
  validateReferralCodeForSignup,
} from "@/lib/referral-helper";
import { normalizeWhatsAppPhone } from "@/lib/whatsapp";

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    `register:whatsapp:${getClientIp(request)}`,
    10,
    15 * 60_000
  );
  if (limited) return limited;

  let body: {
    phone?: unknown;
    name?: unknown;
    password?: unknown;
    defaultAddress?: unknown;
    referralCode?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
  const phone = normalizeWhatsAppPhone(rawPhone);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const defaultAddress =
    typeof body.defaultAddress === "string" && body.defaultAddress.trim()
      ? body.defaultAddress.trim().slice(0, 400)
      : null;

  if (phone.length < 10 || name.length < 2 || name.length > 120) {
    return NextResponse.json(
      { error: "Please enter your name and verified WhatsApp number." },
      { status: 400 }
    );
  }

  if (password.length < 6 || password.length > 200) {
    return NextResponse.json(
      {
        error:
          "Please set a password (at least 6 characters) so you can log in next time without OTP.",
      },
      { status: 400 }
    );
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Ensure an unconsumed verified WhatsApp OTP exists within the last 15 minutes
    const verifiedCheck = await client.query<{ id: string }>(
      `SELECT id
       FROM otp_verifications
       WHERE channel = 'whatsapp'
         AND target = $1
         AND verified_at IS NOT NULL
         AND consumed_at IS NULL
         AND verified_at > NOW() - INTERVAL '15 minutes'
       ORDER BY verified_at DESC
       LIMIT 1
       FOR UPDATE`,
      [phone]
    );

    if (verifiedCheck.rows.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "WhatsApp verification expired. Please verify OTP again." },
        { status: 401 }
      );
    }

    const syntheticEmail = `${phone}@whatsapp.khaofox.pk`;
    const passwordHash = hashPassword(password);

    const existingBlocked = await client.query<{ is_blocked: boolean }>(
      `SELECT is_blocked FROM customers
       WHERE LOWER(email) = LOWER($1)
          OR RIGHT(REGEXP_REPLACE(phone, '\\D', '', 'g'), 10) = $2
       LIMIT 1`,
      [syntheticEmail, phone.slice(-10)]
    );
    if (existingBlocked.rows[0]?.is_blocked) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Your account has been blocked by Khaofox Admin." },
        { status: 403 }
      );
    }

    const refErr = await validateReferralCodeForSignup(body.referralCode);
    if (refErr) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: refErr }, { status: 400 });
    }

    const insertRes = await client.query<{ id: string }>(
      `INSERT INTO customers (name, phone, email, password_hash, has_custom_password, default_address, last_seen_at)
       VALUES ($1, $2, $3, $4, TRUE, $5, NOW())
       ON CONFLICT (email) DO UPDATE
         SET name = EXCLUDED.name,
             phone = EXCLUDED.phone,
             password_hash = EXCLUDED.password_hash,
             has_custom_password = TRUE,
             default_address = COALESCE(EXCLUDED.default_address, customers.default_address),
             last_seen_at = NOW()
       RETURNING id`,
      [name, phone, syntheticEmail, passwordHash, defaultAddress]
    );

    await client.query(
      `UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1`,
      [verifiedCheck.rows[0].id]
    );

    await client.query("COMMIT");

    const customerId = insertRes.rows[0].id;
    const refApplied = await applyReferralCodeToCustomer(
      customerId,
      body.referralCode
    );
    const welcomeCoupon =
      refApplied.ok && refApplied.applied ? refApplied.welcomeCoupon : null;

    const token = signCustomerToken({
      customerId,
      name,
      phone,
      email: syntheticEmail,
      defaultAddress,
    });

    const response = NextResponse.json(
      {
        ok: true,
        token,
        welcomeCoupon,
        customer: {
          customerId,
          name,
          phone,
          email: syntheticEmail,
          defaultAddress,
          hasCustomPassword: true,
        },
      },
      { status: 201 }
    );
    response.cookies.set(CUSTOMER_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("[WhatsApp Register] Failed:", err);
    return NextResponse.json(
      { error: "Could not complete WhatsApp signup." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
