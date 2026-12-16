import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";

export interface SubscriptionRequestItem {
  id: string;
  amountPkr: number;
  transactionId: string;
  status: string;
  createdAt: string;
}

interface SubRow {
  id: string;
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
    const result = await query<SubRow>(
      `SELECT id, amount_pkr, transaction_id, status, created_at::text AS created_at
       FROM subscription_requests
       WHERE restaurant_id = $1
       ORDER BY created_at DESC
       LIMIT 20`,
      [session.restaurantId]
    );

    return NextResponse.json({
      requests: result.rows.map((r) => ({
        id: r.id,
        amountPkr: r.amount_pkr,
        transactionId: r.transaction_id,
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load subscription requests." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { transactionId?: unknown };
  try {
    body = (await request.json()) as { transactionId?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const transactionId =
    typeof body.transactionId === "string" ? body.transactionId.trim() : "";

  if (transactionId.length < 4 || transactionId.length > 80) {
    return NextResponse.json(
      { error: "Please enter a valid Transaction ID." },
      { status: 400 }
    );
  }

  try {
    const result = await query<SubRow>(
      `INSERT INTO subscription_requests (restaurant_id, amount_pkr, transaction_id, status)
       VALUES ($1, 1500, $2, 'pending')
       RETURNING id, amount_pkr, transaction_id, status, created_at::text AS created_at`,
      [session.restaurantId, transactionId]
    );

    const row = result.rows[0];
    return NextResponse.json(
      {
        request: {
          id: row.id,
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
      { error: "Could not submit subscription request." },
      { status: 500 }
    );
  }
}
