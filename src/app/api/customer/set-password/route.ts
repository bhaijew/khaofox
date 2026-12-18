import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { getCustomerSession } from "@/lib/customer-auth";
import { query } from "@/lib/db";

export async function POST(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { password?: unknown };
  try {
    body = (await request.json()) as { password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < 6 || password.length > 200) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters long." },
      { status: 400 }
    );
  }

  try {
    const passwordHash = hashPassword(password);
    await query(
      `UPDATE customers
       SET password_hash = $1, has_custom_password = TRUE
       WHERE id = $2`,
      [passwordHash, session.customerId]
    );
    return NextResponse.json({ ok: true, hasCustomPassword: true });
  } catch {
    return NextResponse.json(
      { error: "Could not save password right now." },
      { status: 500 }
    );
  }
}
