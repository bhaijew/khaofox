import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function POST(request: Request) {
  let body: { email?: unknown };
  try {
    body = (await request.json()) as { email?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

  if (!email || !email.includes("@") || email.length > 255) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  try {
    const result = await query<{ id: string }>(
      `SELECT id FROM customers WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );
    return NextResponse.json({ exists: result.rows.length > 0 });
  } catch {
    return NextResponse.json(
      { error: "Could not check email right now." },
      { status: 500 }
    );
  }
}
