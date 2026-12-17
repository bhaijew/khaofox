import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";

export interface PartnerDeletionRequest {
  id: string;
  reason: string | null;
  status: "pending" | "approved" | "rejected" | "cancelled";
  createdAt: string;
  resolvedAt: string | null;
}

export async function GET() {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const res = await query<{
      id: string;
      reason: string | null;
      status: "pending" | "approved" | "rejected" | "cancelled";
      created_at: string;
      resolved_at: string | null;
    }>(
      `SELECT id, reason, status, created_at::text AS created_at, resolved_at::text AS resolved_at
       FROM deletion_requests
       WHERE restaurant_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [session.restaurantId]
    );

    const row = res.rows[0];
    return NextResponse.json({
      request: row
        ? ({
            id: row.id,
            reason: row.reason,
            status: row.status,
            createdAt: row.created_at,
            resolvedAt: row.resolved_at,
          } satisfies PartnerDeletionRequest)
        : null,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load deletion request status." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { reason?: unknown };
  try {
    body = (await request.json()) as { reason?: unknown };
  } catch {
    body = {};
  }

  const reason =
    typeof body.reason === "string" && body.reason.trim().length > 0
      ? body.reason.trim().slice(0, 400)
      : null;

  try {
    const existing = await query<{ id: string }>(
      `SELECT id FROM deletion_requests
       WHERE restaurant_id = $1 AND status = 'pending'
       LIMIT 1`,
      [session.restaurantId]
    );

    if (existing.rows.length > 0) {
      return NextResponse.json(
        { error: "A deletion request is already pending Super Admin approval." },
        { status: 409 }
      );
    }

    const inserted = await query<{
      id: string;
      reason: string | null;
      status: "pending";
      created_at: string;
    }>(
      `INSERT INTO deletion_requests (restaurant_id, reason, status)
       VALUES ($1, $2, 'pending')
       RETURNING id, reason, status, created_at::text AS created_at`,
      [session.restaurantId, reason]
    );

    const row = inserted.rows[0];
    return NextResponse.json(
      {
        ok: true,
        request: {
          id: row.id,
          reason: row.reason,
          status: row.status,
          createdAt: row.created_at,
          resolvedAt: null,
        } satisfies PartnerDeletionRequest,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not submit deletion request." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await query(
      `UPDATE deletion_requests
       SET status = 'cancelled', resolved_at = NOW()
       WHERE restaurant_id = $1 AND status = 'pending'`,
      [session.restaurantId]
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Could not cancel deletion request." },
      { status: 500 }
    );
  }
}
