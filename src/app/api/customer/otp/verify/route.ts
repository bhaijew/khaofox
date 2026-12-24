import { NextResponse } from "next/server";
import { verifyPassword } from "@/lib/auth";
import { CUSTOMER_COOKIE_NAME, signCustomerToken } from "@/lib/customer-auth";
import { query } from "@/lib/db";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizeWhatsAppPhone } from "@/lib/whatsapp";

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    `otp-verify:ip:${getClientIp(request)}`,
    20,
    15 * 60_000
  );
  if (limited) return limited;

  let body: {
    channel?: unknown;
    target?: unknown;
    code?: unknown;
    purpose?: unknown;
  };
  try {
    body = (await request.json()) as {
      channel?: unknown;
      target?: unknown;
      code?: unknown;
      purpose?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const channel =
    body.channel === "whatsapp"
      ? "whatsapp"
      : body.channel === "email"
      ? "email"
      : null;
  const rawTarget = typeof body.target === "string" ? body.target.trim() : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";

  if (!channel || !rawTarget || !/^\d{4}$/.test(code)) {
    return NextResponse.json(
      { error: "Please enter the 4-digit verification code." },
      { status: 400 }
    );
  }

  const target =
    channel === "email"
      ? rawTarget.toLowerCase()
      : normalizeWhatsAppPhone(rawTarget);

  try {
    const otpRes = await query<{
      id: string;
      code_hash: string;
      attempts: number;
    }>(
      `SELECT id, code_hash, attempts
       FROM otp_verifications
       WHERE channel = $1
         AND target = $2
         AND verified_at IS NULL
         AND expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 1`,
      [channel, target]
    );

    const record = otpRes.rows[0];
    if (!record) {
      return NextResponse.json(
        { error: "Code expired or not found. Please request a new code." },
        { status: 400 }
      );
    }

    if (record.attempts >= 5) {
      return NextResponse.json(
        { error: "Too many incorrect attempts. Please request a new code." },
        { status: 429 }
      );
    }

    if (!verifyPassword(code, record.code_hash)) {
      await query(
        `UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = $1`,
        [record.id]
      );
      return NextResponse.json(
        { error: "Incorrect 4-digit code. Please try again." },
        { status: 401 }
      );
    }

    await query(
      `UPDATE otp_verifications SET verified_at = NOW() WHERE id = $1`,
      [record.id]
    );

    if (channel === "email" || body.purpose === "verify_only") {
      return NextResponse.json({ ok: true, verified: true });
    }

    // For WhatsApp login: check if customer already exists by last 10 digits
    const last10 = target.slice(-10);
    const customerRes = await query<{
      id: string;
      name: string;
      phone: string;
      email: string;
      default_address: string | null;
      is_blocked: boolean;
      has_custom_password: boolean;
    }>(
      `SELECT id, name, phone, email, default_address,
              COALESCE(is_blocked, FALSE) AS is_blocked,
              COALESCE(has_custom_password, FALSE) AS has_custom_password
       FROM customers
       WHERE RIGHT(REGEXP_REPLACE(phone, '\\D', '', 'g'), 10) = $1
       LIMIT 1`,
      [last10]
    );

    const customer = customerRes.rows[0];
    if (!customer) {
      return NextResponse.json({
        ok: true,
        verified: true,
        isNewCustomer: true,
        phone: target,
      });
    }

    if (customer.is_blocked) {
      return NextResponse.json(
        { error: "Your account has been blocked by Chaskbox Admin." },
        { status: 403 }
      );
    }

    await query(`UPDATE customers SET last_seen_at = NOW() WHERE id = $1`, [
      customer.id,
    ]);

    const token = signCustomerToken({
      customerId: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      defaultAddress: customer.default_address,
    });

    const response = NextResponse.json({
      ok: true,
      verified: true,
      isNewCustomer: false,
      needsPasswordSetup: !customer.has_custom_password,
      customer: {
        customerId: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        defaultAddress: customer.default_address,
        hasCustomPassword: Boolean(customer.has_custom_password),
      },
    });
    response.cookies.set(CUSTOMER_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (err) {
    console.error("[OTP Verify] Failed:", err);
    return NextResponse.json(
      { error: "Could not verify code right now." },
      { status: 500 }
    );
  }
}
