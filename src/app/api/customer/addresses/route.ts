import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { getPool, query } from "@/lib/db";

export interface SavedCustomerAddress {
  id: string;
  label: string;
  address: string;
  areaSlug: string | null;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
  createdAt: string;
}

export async function GET() {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ addresses: [] });
  }

  try {
    const res = await query<{
      id: string;
      label: string;
      address: string;
      area_slug: string | null;
      latitude: number | null;
      longitude: number | null;
      is_default: boolean;
      created_at: string;
    }>(
      `SELECT id, label, address, area_slug, latitude, longitude, is_default, created_at::text AS created_at
       FROM customer_addresses
       WHERE customer_id = $1
       ORDER BY is_default DESC, created_at DESC
       LIMIT 10`,
      [session.customerId]
    );

    return NextResponse.json({
      addresses: res.rows.map((r) => ({
        id: r.id,
        label: r.label,
        address: r.address,
        areaSlug: r.area_slug,
        latitude: r.latitude,
        longitude: r.longitude,
        isDefault: r.is_default,
        createdAt: r.created_at,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load saved addresses." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Please log in to save addresses." },
      { status: 401 }
    );
  }

  let body: {
    label?: unknown;
    address?: unknown;
    areaSlug?: unknown;
    latitude?: unknown;
    longitude?: unknown;
    isDefault?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const label =
    typeof body.label === "string" && body.label.trim().length > 0
      ? body.label.trim().slice(0, 40)
      : "Home";
  const address =
    typeof body.address === "string" ? body.address.trim().slice(0, 400) : "";
  const areaSlug =
    typeof body.areaSlug === "string" && body.areaSlug.trim().length > 0
      ? body.areaSlug.trim().toLowerCase().slice(0, 60)
      : null;
  const latitude =
    typeof body.latitude === "number" &&
    Number.isFinite(body.latitude) &&
    body.latitude >= -90 &&
    body.latitude <= 90
      ? Number(body.latitude.toFixed(6))
      : null;
  const longitude =
    typeof body.longitude === "number" &&
    Number.isFinite(body.longitude) &&
    body.longitude >= -180 &&
    body.longitude <= 180
      ? Number(body.longitude.toFixed(6))
      : null;
  const isDefault = Boolean(body.isDefault);

  if (address.length < 5) {
    return NextResponse.json(
      { error: "Please enter a complete address (min 5 characters)." },
      { status: 400 }
    );
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const countRes = await client.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM customer_addresses WHERE customer_id = $1`,
      [session.customerId]
    );
    if ((countRes.rows[0]?.cnt ?? 0) >= 8) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "You can save up to 8 addresses. Delete an old one first." },
        { status: 400 }
      );
    }

    const makeDefault = isDefault || (countRes.rows[0]?.cnt ?? 0) === 0;
    if (makeDefault) {
      await client.query(
        `UPDATE customer_addresses SET is_default = FALSE WHERE customer_id = $1`,
        [session.customerId]
      );
    }

    const insertRes = await client.query<{
      id: string;
      label: string;
      address: string;
      area_slug: string | null;
      latitude: number | null;
      longitude: number | null;
      is_default: boolean;
      created_at: string;
    }>(
      `INSERT INTO customer_addresses (customer_id, label, address, area_slug, latitude, longitude, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, label, address, area_slug, latitude, longitude, is_default, created_at::text AS created_at`,
      [session.customerId, label, address, areaSlug, latitude, longitude, makeDefault]
    );

    if (makeDefault) {
      await client.query(
        `UPDATE customers SET default_address = $1 WHERE id = $2`,
        [address, session.customerId]
      );
    }

    await client.query("COMMIT");
    const r = insertRes.rows[0];
    return NextResponse.json(
      {
        ok: true,
        address: {
          id: r.id,
          label: r.label,
          address: r.address,
          areaSlug: r.area_slug,
          latitude: r.latitude,
          longitude: r.longitude,
          isDefault: r.is_default,
          createdAt: r.created_at,
        } satisfies SavedCustomerAddress,
      },
      { status: 201 }
    );
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Could not save address." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}

export async function DELETE(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return NextResponse.json({ error: "Address ID is required." }, { status: 400 });
  }

  try {
    await query(
      `DELETE FROM customer_addresses WHERE id = $1 AND customer_id = $2`,
      [id, session.customerId]
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Could not delete address." },
      { status: 500 }
    );
  }
}
