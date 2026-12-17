import { NextResponse } from "next/server";
import { verifyPassword } from "@/lib/auth";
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
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    `login:customer:${getClientIp(request)}`,
    12,
    15 * 60_000
  );
  if (limited) return limited;

  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password || email.length > 255 || password.length > 200) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 }
    );
  }

  try {
    const result = await query<CustomerRow>(
      `SELECT id, name, phone, email, password_hash, default_address, is_blocked
       FROM customers
       WHERE LOWER(email) = $1
       LIMIT 1`,
      [email]
    );

    const customer = result.rows[0];
    if (!customer || !verifyPassword(password, customer.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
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

    const token = signCustomerToken({
      customerId: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      defaultAddress: customer.default_address,
    });

    const response = NextResponse.json({
      ok: true,
      customer: {
        customerId: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        defaultAddress: customer.default_address,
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
