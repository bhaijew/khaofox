import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";

export const TAX_AGREEMENT_VERSION = "v1.0";

export interface PartnerTaxAgreementRecord {
  accepted: boolean;
  acceptedAt: string | null;
  ownerName: string | null;
  cnicOrNtn: string | null;
  acceptedIp: string | null;
  version: string;
  restaurantName: string;
  areaName: string;
  phone: string;
  email: string;
  referenceId: string;
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim().slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim().slice(0, 64);
  return "recorded-via-https";
}

export async function GET() {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const res = await query<{
      id: string;
      name: string;
      phone: string;
      area_name: string;
      tax_agreement_accepted: boolean;
      tax_agreement_accepted_at: string | null;
      tax_agreement_owner_name: string | null;
      tax_agreement_cnic: string | null;
      tax_agreement_ip: string | null;
      tax_agreement_version: string | null;
    }>(
      `SELECT
        r.id,
        r.name,
        r.phone,
        a.name AS area_name,
        COALESCE(r.tax_agreement_accepted, FALSE) AS tax_agreement_accepted,
        r.tax_agreement_accepted_at::text AS tax_agreement_accepted_at,
        r.tax_agreement_owner_name,
        r.tax_agreement_cnic,
        r.tax_agreement_ip,
        COALESCE(r.tax_agreement_version, 'v1.0') AS tax_agreement_version
      FROM restaurants r
      INNER JOIN areas a ON a.id = r.area_id
      WHERE r.id = $1
      LIMIT 1`,
      [session.restaurantId]
    );

    const row = res.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
    }

    const agreement: PartnerTaxAgreementRecord = {
      accepted: Boolean(row.tax_agreement_accepted),
      acceptedAt: row.tax_agreement_accepted_at,
      ownerName: row.tax_agreement_owner_name,
      cnicOrNtn: row.tax_agreement_cnic,
      acceptedIp: row.tax_agreement_ip,
      version: row.tax_agreement_version ?? TAX_AGREEMENT_VERSION,
      restaurantName: row.name,
      areaName: row.area_name,
      phone: row.phone,
      email: session.email,
      referenceId: `KF-TAX-${row.id.slice(0, 8).toUpperCase()}`,
    };

    return NextResponse.json(
      { agreement },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not load tax compliance declaration." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    ownerName?: unknown;
    cnicOrNtn?: unknown;
    confirmed?: unknown;
  };
  try {
    body = (await request.json()) as {
      ownerName?: unknown;
      cnicOrNtn?: unknown;
      confirmed?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const ownerName =
    typeof body.ownerName === "string" ? body.ownerName.trim() : "";
  const cnicOrNtn =
    typeof body.cnicOrNtn === "string" ? body.cnicOrNtn.trim().slice(0, 30) : "";
  const confirmed = body.confirmed === true;

  if (!confirmed) {
    return NextResponse.json(
      { error: "Please check the confirmation box to accept tax responsibility." },
      { status: 400 }
    );
  }

  if (ownerName.length < 3 || ownerName.length > 120) {
    return NextResponse.json(
      { error: "Please enter the restaurant owner's full legal name (at least 3 characters)." },
      { status: 400 }
    );
  }

  const clientIp = getClientIp(request);

  try {
    const res = await query<{
      id: string;
      name: string;
      phone: string;
      tax_agreement_accepted_at: string;
      tax_agreement_owner_name: string;
      tax_agreement_cnic: string | null;
      tax_agreement_ip: string | null;
      tax_agreement_version: string;
    }>(
      `UPDATE restaurants
       SET
         tax_agreement_accepted = TRUE,
         tax_agreement_accepted_at = NOW(),
         tax_agreement_owner_name = $2,
         tax_agreement_cnic = NULLIF($3, ''),
         tax_agreement_ip = $4,
         tax_agreement_version = $5,
         updated_at = NOW()
       WHERE id = $1
       RETURNING
         id,
         name,
         phone,
         tax_agreement_accepted_at::text AS tax_agreement_accepted_at,
         tax_agreement_owner_name,
         tax_agreement_cnic,
         tax_agreement_ip,
         tax_agreement_version`,
      [
        session.restaurantId,
        ownerName,
        cnicOrNtn,
        clientIp,
        TAX_AGREEMENT_VERSION,
      ]
    );

    const row = res.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
    }

    const areaRes = await query<{ area_name: string }>(
      `SELECT a.name AS area_name
       FROM restaurants r
       INNER JOIN areas a ON a.id = r.area_id
       WHERE r.id = $1
       LIMIT 1`,
      [session.restaurantId]
    );

    const agreement: PartnerTaxAgreementRecord = {
      accepted: true,
      acceptedAt: row.tax_agreement_accepted_at,
      ownerName: row.tax_agreement_owner_name,
      cnicOrNtn: row.tax_agreement_cnic,
      acceptedIp: row.tax_agreement_ip,
      version: row.tax_agreement_version,
      restaurantName: row.name,
      areaName: areaRes.rows[0]?.area_name ?? "",
      phone: row.phone,
      email: session.email,
      referenceId: `KF-TAX-${row.id.slice(0, 8).toUpperCase()}`,
    };

    return NextResponse.json(
      { ok: true, agreement },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not save your tax declaration. Please try again." },
      { status: 500 }
    );
  }
}
