import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { CUSTOMER_COOKIE_NAME, signCustomerToken } from "@/lib/customer-auth";
import { query } from "@/lib/db";
import {
  applyReferralCodeToCustomer,
  validateReferralCodeForSignup,
} from "@/lib/referral-helper";
import { normalizeWhatsAppPhone } from "@/lib/whatsapp";

export async function POST(request: Request) {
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

  try {
    // Ensure a verified WhatsApp OTP exists within the last 15 minutes
    const verifiedCheck = await query<{ id: string }>(
      `SELECT id
       FROM otp_verifications
       WHERE channel = 'whatsapp'
         AND target = $1
         AND verified_at IS NOT NULL
         AND verified_at > NOW() - INTERVAL '15 minutes'
       ORDER BY verified_at DESC
       LIMIT 1`,
      [phone]
    );

    if (verifiedCheck.rows.length === 0) {
      return NextResponse.json(
        { error: "WhatsApp verification expired. Please verify OTP again." },
        { status: 401 }
      );
    }

    const syntheticEmail = `${phone}@whatsapp.khaofox.pk`;
    const passwordHash = hashPassword(password);

    const existingBlocked = await query<{ is_blocked: boolean }>(
      `SELECT is_blocked FROM customers
       WHERE LOWER(email) = LOWER($1)
          OR RIGHT(REGEXP_REPLACE(phone, '\\D', '', 'g'), 10) = $2
       LIMIT 1`,
      [syntheticEmail, phone.slice(-10)]
    );
    if (existingBlocked.rows[0]?.is_blocked) {
      return NextResponse.json(
        { error: "Your account has been blocked by Khaofox Admin." },
        { status: 403 }
      );
    }

    const refErr = await validateReferralCodeForSignup(body.referralCode);
    if (refErr) {
      return NextResponse.json({ error: refErr }, { status: 400 });
    }

    const insertRes = await query<{ id: string }>(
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
    console.error("[WhatsApp Register] Failed:", err);
    return NextResponse.json(
      { error: "Could not complete WhatsApp signup." },
      { status: 500 }
    );
  }
}
