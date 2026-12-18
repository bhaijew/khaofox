import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function POST(request: Request) {
  let body: { email?: unknown; identifier?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; identifier?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const raw =
    typeof body.identifier === "string" && body.identifier.trim().length > 0
      ? body.identifier.trim()
      : typeof body.email === "string"
      ? body.email.trim()
      : "";

  if (!raw || raw.length > 255) {
    return NextResponse.json(
      { error: "Please enter a valid email address or WhatsApp number." },
      { status: 400 }
    );
  }

  const isEmail = raw.includes("@");
  const phoneLast10 = raw.replace(/\D/g, "").slice(-10);

  if (!isEmail && phoneLast10.length < 10) {
    return NextResponse.json(
      { error: "Please enter a valid email address or 10+ digit WhatsApp number." },
      { status: 400 }
    );
  }

  try {
    const result = isEmail
      ? await query<{ id: string; has_custom_password: boolean }>(
          `SELECT id, COALESCE(has_custom_password, FALSE) AS has_custom_password
           FROM customers
           WHERE LOWER(email) = $1
           LIMIT 1`,
          [raw.toLowerCase()]
        )
      : await query<{ id: string; has_custom_password: boolean }>(
          `SELECT id, COALESCE(has_custom_password, FALSE) AS has_custom_password
           FROM customers
           WHERE RIGHT(REGEXP_REPLACE(phone, '\\D', '', 'g'), 10) = $1
           LIMIT 1`,
          [phoneLast10]
        );
    const row = result.rows[0];
    return NextResponse.json({
      exists: Boolean(row),
      isPhone: !isEmail,
      hasCustomPassword: Boolean(row?.has_custom_password),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not check account right now." },
      { status: 500 }
    );
  }
}
