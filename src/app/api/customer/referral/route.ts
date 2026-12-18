import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { query } from "@/lib/db";
import {
  REFERRAL_MIN_ORDER_PKR,
  REFERRAL_REWARD_PKR,
} from "@/lib/referral-helper";
import { isReferralEnabled } from "@/lib/site-settings";

function makeReferralCode(): string {
  return `KF-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

export interface CustomerReferralInfo {
  referralCode: string;
  rewardPkr: number;
  minOrderPkr: number;
  hasAppliedReferral: boolean;
  myWelcomeCoupon: string | null;
  totalInvited: number;
  rewardedCount: number;
  earnedCoupons: Array<{
    code: string;
    rewardPkr: number;
    createdAt: string;
  }>;
}

export async function GET() {
  const enabled = await isReferralEnabled();
  if (!enabled) {
    return NextResponse.json(
      { referralEnabled: false, referral: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const custRes = await query<{
      referral_code: string | null;
      referred_by: string | null;
    }>(
      `SELECT referral_code, referred_by FROM customers WHERE id = $1 LIMIT 1`,
      [session.customerId]
    );

    const row = custRes.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    let referralCode = row.referral_code;
    if (!referralCode) {
      referralCode = makeReferralCode();
      await query(
        `UPDATE customers SET referral_code = $1 WHERE id = $2 AND referral_code IS NULL`,
        [referralCode, session.customerId]
      );
    }

    const [asReferrer, asReferee] = await Promise.all([
      query<{
        status: string;
        reward_pkr: number;
        referrer_coupon_code: string | null;
        rewarded_at: string | null;
        created_at: string;
      }>(
        `SELECT status, reward_pkr, referrer_coupon_code, rewarded_at::text AS rewarded_at, created_at::text AS created_at
         FROM referrals
         WHERE referrer_id = $1
         ORDER BY created_at DESC`,
        [session.customerId]
      ),
      query<{ referee_coupon_code: string | null }>(
        `SELECT referee_coupon_code FROM referrals WHERE referee_id = $1 LIMIT 1`,
        [session.customerId]
      ),
    ]);

    const invited = asReferrer.rows;
    const rewarded = invited.filter((r) => r.status === "rewarded");

    const info: CustomerReferralInfo = {
      referralCode,
      rewardPkr: REFERRAL_REWARD_PKR,
      minOrderPkr: REFERRAL_MIN_ORDER_PKR,
      hasAppliedReferral: Boolean(row.referred_by || asReferee.rows[0]),
      myWelcomeCoupon: asReferee.rows[0]?.referee_coupon_code ?? null,
      totalInvited: invited.length,
      rewardedCount: rewarded.length,
      earnedCoupons: rewarded
        .filter((r) => Boolean(r.referrer_coupon_code))
        .map((r) => ({
          code: r.referrer_coupon_code!,
          rewardPkr: r.reward_pkr,
          createdAt: r.rewarded_at ?? r.created_at,
        })),
    };

    return NextResponse.json(
      { referralEnabled: true, referral: info },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not load referral info." },
      { status: 500 }
    );
  }
}

export async function POST() {
  return NextResponse.json(
    {
      error:
        "Referral codes can only be applied during new account Sign Up or 1-time Password Setup.",
    },
    { status: 400 }
  );
}
