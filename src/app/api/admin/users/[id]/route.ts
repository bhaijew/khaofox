import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { logCustomerActivity } from "@/lib/customer-activity";
import { query } from "@/lib/db";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: { isBlocked?: unknown };
  try {
    body = (await request.json()) as { isBlocked?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (typeof body.isBlocked !== "boolean") {
    return NextResponse.json(
      { error: "isBlocked boolean is required." },
      { status: 400 }
    );
  }

  try {
    const result = await query<{ id: string; is_blocked: boolean }>(
      body.isBlocked
        ? `UPDATE customers
           SET is_blocked = TRUE, block_reason = 'Blocked by Super Admin'
           WHERE id = $1
           RETURNING id, is_blocked`
        : `UPDATE customers
           SET is_blocked = FALSE, temp_blocked_until = NULL, block_reason = NULL
           WHERE id = $1
           RETURNING id, is_blocked`,
      [id]
    );

    if (result.rowCount === 0) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    if (body.isBlocked) {
      // Remove any active live visitor sessions tied to this blocked user
      await query(`DELETE FROM site_visitors WHERE customer_id = $1`, [id]);
    } else {
      await logCustomerActivity({
        customerId: id,
        eventType: "admin_unblocked",
        summary: "Super Admin unblocked account and cleared any temporary block.",
      });
    }

    return NextResponse.json({
      ok: true,
      id: result.rows[0].id,
      isBlocked: result.rows[0].is_blocked,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not update user status." },
      { status: 500 }
    );
  }
}
