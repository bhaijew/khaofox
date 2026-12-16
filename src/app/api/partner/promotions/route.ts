import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";

export interface PromotionRequestItem {
  id: string;
  packageKey: string;
  days: number;
  amountPkr: number;
  transactionId: string;
  status: string;
  createdAt: string;
}

interface PromoRow {
  id: string;
  package_key: string;
  days: number;
  amount_pkr: number;
  transaction_id: string;
  status: string;
  created_at: string;
}

export async function GET() {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await query<PromoRow>(
      `SELECT id, package_key, days, amount_pkr, transaction_id, status, created_at::text AS created_at
       FROM promotion_requests
       WHERE restaurant_id = $1
       ORDER BY created_at DESC
       LIMIT 20`,
      [session.restaurantId]
    );

    return NextResponse.json({
      requests: result.rows.map((r) => ({
        id: r.id,
        packageKey: r.package_key,
        days: r.days,
        amountPkr: r.amount_pkr,
        transactionId: r.transaction_id,
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load promotion requests." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { packageKey?: unknown; transactionId?: unknown };
  try {
    body = (await request.json()) as {
      packageKey?: unknown;
      transactionId?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const packageKey = body.packageKey === "3days" ? "3days" : "6days";
  const days = packageKey === "3days" ? 3 : 6;
  const amountPkr = packageKey === "3days" ? 1000 : 2000;
  const transactionId =
    typeof body.transactionId === "string" ? body.transactionId.trim() : "";

  if (transactionId.length < 4 || transactionId.length > 80) {
    return NextResponse.json(
      { error: "Please enter a valid Transaction ID." },
      { status: 400 }
    );
  }

  try {
    const result = await query<PromoRow>(
      `INSERT INTO promotion_requests (restaurant_id, package_key, days, amount_pkr, transaction_id, status)
       VALUES ($1, $2, $3, $4, $5, 'pending')
       RETURNING id, package_key, days, amount_pkr, transaction_id, status, created_at::text AS created_at`,
      [session.restaurantId, packageKey, days, amountPkr, transactionId]
    );

    const row = result.rows[0];
    return NextResponse.json(
      {
        request: {
          id: row.id,
          packageKey: row.package_key,
          days: row.days,
          amountPkr: row.amount_pkr,
          transactionId: row.transaction_id,
          status: row.status,
          createdAt: row.created_at,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not submit promotion request." },
      { status: 500 }
    );
  }
}
