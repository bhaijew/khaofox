import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { CUSTOMER_COOKIE_NAME, signCustomerToken } from "@/lib/customer-auth";
import { getPool } from "@/lib/db";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  applyReferralCodeToCustomer,
  validateReferralCodeForSignup,
} from "@/lib/referral-helper";

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    `register:customer:${getClientIp(request)}`,
    10,
    15 * 60_000
  );
  if (limited) return limited;

  let body: {
    name?: unknown;
    phone?: unknown;
    email?: unknown;
    password?: unknown;
    defaultAddress?: unknown;
    referralCode?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const phoneLast10 = phone.replace(/\D/g, "").slice(-10);
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const defaultAddress =
    typeof body.defaultAddress === "string" && body.defaultAddress.trim()
      ? body.defaultAddress.trim().slice(0, 400)
      : null;

  if (
    name.length < 2 ||
    name.length > 120 ||
    phone.length < 10 ||
    phoneLast10.length < 10 ||
    phone.length > 30 ||
    !email.includes("@") ||
    email.length > 255 ||
    password.length < 6 ||
    password.length > 200
  ) {
    return NextResponse.json(
      { error: "Please fill name, phone, email, and password (min 6 chars)." },
      { status: 400 }
    );
  }

  const refErr = await validateReferralCodeForSignup(body.referralCode);
  if (refErr) {
    return NextResponse.json({ error: refErr }, { status: 400 });
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Require an unconsumed verified email OTP within the last 20 minutes
    const verifiedOtp = await client.query<{ id: string }>(
      `SELECT id
       FROM otp_verifications
       WHERE channel = 'email'
         AND target = $1
         AND verified_at IS NOT NULL
         AND consumed_at IS NULL
         AND verified_at > NOW() - INTERVAL '20 minutes'
       ORDER BY verified_at DESC
       LIMIT 1
       FOR UPDATE`,
      [email]
    );
    if (verifiedOtp.rows.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        {
          error:
            "Please verify your email with the 4-digit code before creating an account.",
        },
        { status: 401 }
      );
    }

    const existingEmail = await client.query<{ id: string }>(
      `SELECT id FROM customers WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );
    if (existingEmail.rows.length > 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const existingPhone = await client.query<{ id: string }>(
      `SELECT id FROM customers
       WHERE RIGHT(REGEXP_REPLACE(phone, '\\D', '', 'g'), 10) = $1
       LIMIT 1`,
      [phoneLast10]
    );
    if (existingPhone.rows.length > 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        {
          error:
            "An account with this phone number already exists. Please log in instead.",
        },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const result = await client.query<{ id: string }>(
      `INSERT INTO customers (name, phone, email, password_hash, has_custom_password, default_address, last_seen_at)
       VALUES ($1, $2, $3, $4, TRUE, $5, NOW())
       RETURNING id`,
      [name, phone, email, passwordHash, defaultAddress]
    );

    await client.query(
      `UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1`,
      [verifiedOtp.rows[0].id]
    );

    await client.query("COMMIT");

    const customerId = result.rows[0].id;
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
      email,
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
          email,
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
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Could not register customer account." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
