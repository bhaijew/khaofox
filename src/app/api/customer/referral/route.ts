import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { getPool, query } from "@/lib/db";

const REFERRAL_REWARD_PKR = 150;
const REFERRAL_MIN_ORDER_PKR = 500;

function makeReferralCode(): string {
  return `KF-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function makeCouponCode(prefix: string): string {
  return `${prefix}${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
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

    return NextResponse.json({ referral: info });
  } catch {
    return NextResponse.json(
      { error: "Could not load referral info." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Please log in to apply a referral code." },
      { status: 401 }
    );
  }

  let body: { code?: unknown };
  try {
    body = (await request.json()) as { code?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const code =
    typeof body.code === "string"
      ? body.code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "")
      : "";

  if (!code || code.length < 4) {
    return NextResponse.json(
      { error: "Please enter a valid Khaofox referral code (e.g. KF-A1B2C3)." },
      { status: 400 }
    );
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const meRes = await client.query<{
      id: string;
      referred_by: string | null;
      referral_code: string | null;
    }>(
      `SELECT id, referred_by, referral_code FROM customers WHERE id = $1 LIMIT 1`,
      [session.customerId]
    );
    const me = meRes.rows[0];
    if (!me) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    if (me.referred_by) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "You have already applied a referral code." },
        { status: 409 }
      );
    }
    if (me.referral_code && me.referral_code.toUpperCase() === code) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "You cannot use your own referral code." },
        { status: 400 }
      );
    }

    const referrerRes = await client.query<{ id: string; name: string }>(
      `SELECT id, name FROM customers WHERE UPPER(referral_code) = $1 LIMIT 1`,
      [code]
    );
    const referrer = referrerRes.rows[0];
    if (!referrer) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Referral code not found. Please check and try again." },
        { status: 404 }
      );
    }

    // Generate instant Rs. 150 welcome promo code for the referred friend
    const welcomeCoupon = makeCouponCode("REF150-");
    await client.query(
      `INSERT INTO promo_codes (restaurant_id, code, discount_type, discount_value, min_order_pkr, is_active, expires_at)
       VALUES (NULL, $1, 'flat', $2, $3, TRUE, NOW() + INTERVAL '30 days')`,
      [welcomeCoupon, REFERRAL_REWARD_PKR, REFERRAL_MIN_ORDER_PKR]
    );

    await client.query(
      `UPDATE customers SET referred_by = $1 WHERE id = $2`,
      [referrer.id, session.customerId]
    );

    await client.query(
      `INSERT INTO referrals (referrer_id, referee_id, reward_pkr, referee_coupon_code, status)
       VALUES ($1, $2, $3, $4, 'pending')
       ON CONFLICT (referee_id) DO NOTHING`,
      [referrer.id, session.customerId, REFERRAL_REWARD_PKR, welcomeCoupon]
    );

    await client.query("COMMIT");

    return NextResponse.json({
      ok: true,
      welcomeCoupon,
      rewardPkr: REFERRAL_REWARD_PKR,
      message: `Referral applied! Use promo code ${welcomeCoupon} on orders Rs. ${REFERRAL_MIN_ORDER_PKR}+ to get Rs. ${REFERRAL_REWARD_PKR} OFF!`,
    });
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Could not apply referral code." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
