import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { getCustomerSession } from "@/lib/customer-auth";
import { query } from "@/lib/db";
import {
  applyReferralCodeToCustomer,
  normalizeReferralCode,
} from "@/lib/referral-helper";

export async function POST(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { password?: unknown; referralCode?: unknown };
  try {
    body = (await request.json()) as {
      password?: unknown;
      referralCode?: unknown;
    };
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
    let welcomeCoupon: string | null = null;
    if (normalizeReferralCode(body.referralCode)) {
      const refResult = await applyReferralCodeToCustomer(
        session.customerId,
        body.referralCode
      );
      if (!refResult.ok) {
        return NextResponse.json({ error: refResult.error }, { status: 400 });
      }
      if (refResult.applied) {
        welcomeCoupon = refResult.welcomeCoupon;
      }
    }

    const passwordHash = hashPassword(password);
    await query(
      `UPDATE customers
       SET password_hash = $1, has_custom_password = TRUE
       WHERE id = $2`,
      [passwordHash, session.customerId]
    );
    return NextResponse.json({
      ok: true,
      hasCustomPassword: true,
      welcomeCoupon,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not save password right now." },
      { status: 500 }
    );
  }
}
