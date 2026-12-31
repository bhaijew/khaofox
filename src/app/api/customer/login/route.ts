import { NextResponse } from "next/server";
import { verifyPassword } from "@/lib/auth";
import { logCustomerActivity } from "@/lib/customer-activity";
import { CUSTOMER_COOKIE_NAME, signCustomerToken } from "@/lib/customer-auth";
import { query } from "@/lib/db";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

interface CustomerRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  password_hash: string;
  default_address: string | null;
  is_blocked: boolean;
  has_custom_password: boolean;
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    `login:customer:${getClientIp(request)}`,
    15,
    15 * 60_000
  );
  if (limited) return limited;

  let body: { identifier?: unknown; email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as {
      identifier?: unknown;
      email?: unknown;
      password?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawIdentifier =
    typeof body.identifier === "string" && body.identifier.trim().length > 0
      ? body.identifier.trim()
      : typeof body.email === "string"
      ? body.email.trim()
      : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (
    !rawIdentifier ||
    !password ||
    rawIdentifier.length > 255 ||
    password.length > 200
  ) {
    return NextResponse.json(
      { error: "WhatsApp number or email and password are required." },
      { status: 400 }
    );
  }

  const isEmail = rawIdentifier.includes("@");
  const normalizedEmail = rawIdentifier.toLowerCase();
  const phoneLast10 = rawIdentifier.replace(/\D/g, "").slice(-10);

  if (!isEmail && phoneLast10.length < 10) {
    return NextResponse.json(
      { error: "Please enter a valid WhatsApp number or email address." },
      { status: 400 }
    );
  }

  try {
    const result = isEmail
      ? await query<CustomerRow>(
          `SELECT id, name, phone, email, password_hash, default_address,
                  COALESCE(is_blocked, FALSE) AS is_blocked,
                  COALESCE(has_custom_password, FALSE) AS has_custom_password
           FROM customers
           WHERE LOWER(email) = $1
           LIMIT 1`,
          [normalizedEmail]
        )
      : await query<CustomerRow>(
          `SELECT id, name, phone, email, password_hash, default_address,
                  COALESCE(is_blocked, FALSE) AS is_blocked,
                  COALESCE(has_custom_password, FALSE) AS has_custom_password
           FROM customers
           WHERE RIGHT(REGEXP_REPLACE(phone, '\\D', '', 'g'), 10) = $1
           ORDER BY COALESCE(has_custom_password, FALSE) DESC, created_at DESC
           LIMIT 1`,
          [phoneLast10]
        );

    const customer = result.rows[0];
    if (!customer) {
      return NextResponse.json(
        { error: "Invalid WhatsApp number / email or password." },
        { status: 401 }
      );
    }

    if (!verifyPassword(password, customer.password_hash)) {
      if (!customer.has_custom_password) {
        return NextResponse.json(
          {
            error:
              "You haven't set a password on this account yet. Log in once with WhatsApp OTP to set your password!",
            needsOtpFirst: true,
          },
          { status: 401 }
        );
      }
      return NextResponse.json(
        { error: "Invalid WhatsApp number / email or password." },
        { status: 401 }
      );
    }

    if (customer.is_blocked) {
      return NextResponse.json(
        { error: "Your account has been blocked by Khaofox Admin." },
        { status: 403 }
      );
    }

    await query(`UPDATE customers SET last_seen_at = NOW() WHERE id = $1`, [
      customer.id,
    ]);
    void logCustomerActivity({
      customerId: customer.id,
      eventType: "login",
      path: "/",
      summary: `Logged in via Password (${customer.phone || customer.email})`,
    });

    const token = signCustomerToken({
      customerId: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      defaultAddress: customer.default_address,
    });

    const response = NextResponse.json({
      ok: true,
      token,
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
  } catch {
    return NextResponse.json(
      { error: "Could not log in right now." },
      { status: 500 }
    );
  }
}
