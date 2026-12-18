import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { CUSTOMER_COOKIE_NAME, signCustomerToken } from "@/lib/customer-auth";
import { query } from "@/lib/db";
import {
  applyReferralCodeToCustomer,
  validateReferralCodeForSignup,
} from "@/lib/referral-helper";

export async function POST(request: Request) {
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
    phone.length < 7 ||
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

  try {
    const existing = await query<{ id: string }>(
      `SELECT id FROM customers WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );
    if (existing.rows.length > 0) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const refErr = await validateReferralCodeForSignup(body.referralCode);
    if (refErr) {
      return NextResponse.json({ error: refErr }, { status: 400 });
    }

    const passwordHash = hashPassword(password);
    const result = await query<{ id: string }>(
      `INSERT INTO customers (name, phone, email, password_hash, has_custom_password, default_address)
       VALUES ($1, $2, $3, $4, TRUE, $5)
       RETURNING id`,
      [name, phone, email, passwordHash, defaultAddress]
    );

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
    return NextResponse.json(
      { error: "Could not register customer account." },
      { status: 500 }
    );
  }
}
