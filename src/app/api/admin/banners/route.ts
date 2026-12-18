import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { query } from "@/lib/db";
import { invalidateHomeBannersCache } from "@/lib/restaurants";

const ALLOWED_GRADIENTS = new Set(["crimson", "amber", "emerald", "indigo", "dark"]);
const SAFE_IMG_DATA_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMG_LEN = 1_100_000;

function isValidBannerImage(val: unknown): val is string | null {
  if (val === null || val === "" || val === undefined) return true;
  if (typeof val !== "string") return false;
  if (val.startsWith("/")) return val.length <= 300;
  if (val.startsWith("data:image/")) {
    return val.length <= MAX_IMG_LEN && SAFE_IMG_DATA_RE.test(val);
  }
  return false;
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const res = await query<{
      id: string;
      title: string;
      subtitle: string | null;
      badge_text: string | null;
      cta_text: string | null;
      cta_href: string | null;
      bg_gradient: string;
      image_url: string | null;
      area_slug: string | null;
      is_active: boolean;
      sort_order: number;
      created_at: string;
    }>(
      `SELECT
        id,
        title,
        subtitle,
        badge_text,
        cta_text,
        cta_href,
        bg_gradient,
        CASE
          WHEN image_url IS NULL OR image_url = '' THEN NULL
          WHEN image_url LIKE 'data:%' THEN '/api/media/banner/' || id::text
          ELSE image_url
        END AS image_url,
        area_slug,
        is_active,
        sort_order,
        created_at::text AS created_at
       FROM home_banners
       ORDER BY sort_order ASC, created_at DESC`
    );

    return NextResponse.json({
      banners: res.rows.map((r) => ({
        id: r.id,
        title: r.title,
        subtitle: r.subtitle,
        badgeText: r.badge_text,
        ctaText: r.cta_text ?? "Order Now",
        ctaHref: r.cta_href ?? "#restaurants-list",
        bgGradient: r.bg_gradient,
        imageUrl: r.image_url,
        areaSlug: r.area_slug,
        isActive: r.is_active,
        sortOrder: r.sort_order,
        createdAt: r.created_at,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load banners." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    title?: unknown;
    subtitle?: unknown;
    badgeText?: unknown;
    ctaText?: unknown;
    ctaHref?: unknown;
    bgGradient?: unknown;
    imageUrl?: unknown;
    areaSlug?: unknown;
    sortOrder?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title.trim().slice(0, 100) : "";
  const subtitle =
    typeof body.subtitle === "string" && body.subtitle.trim()
      ? body.subtitle.trim().slice(0, 200)
      : null;
  const badgeText =
    typeof body.badgeText === "string" && body.badgeText.trim()
      ? body.badgeText.trim().slice(0, 40)
      : null;
  const ctaText =
    typeof body.ctaText === "string" && body.ctaText.trim()
      ? body.ctaText.trim().slice(0, 40)
      : "Order Now";
  const rawCtaHref =
    typeof body.ctaHref === "string" && body.ctaHref.trim()
      ? body.ctaHref.trim().slice(0, 250)
      : "#restaurants-list";
  const ctaHref =
    rawCtaHref.startsWith("/") ||
    rawCtaHref.startsWith("#") ||
    /^https:\/\//i.test(rawCtaHref)
      ? rawCtaHref
      : "#restaurants-list";
  const bgGradient =
    typeof body.bgGradient === "string" && ALLOWED_GRADIENTS.has(body.bgGradient)
      ? body.bgGradient
      : "crimson";
  const areaSlug =
    typeof body.areaSlug === "string" &&
    body.areaSlug.trim() &&
    body.areaSlug !== "all"
      ? body.areaSlug.trim().toLowerCase().slice(0, 60)
      : null;
  const sortOrder =
    typeof body.sortOrder === "number" && Number.isFinite(body.sortOrder)
      ? Math.max(0, Math.min(999, Math.round(body.sortOrder)))
      : 0;

  if (!isValidBannerImage(body.imageUrl)) {
    return NextResponse.json(
      { error: "Banner image must be PNG/JPG/WebP under 750KB." },
      { status: 400 }
    );
  }
  const imageUrl =
    typeof body.imageUrl === "string" && body.imageUrl.trim()
      ? body.imageUrl.trim()
      : "/categories/biryani.jpg";

  if (title.length < 3) {
    return NextResponse.json(
      { error: "Banner title must be at least 3 characters." },
      { status: 400 }
    );
  }

  try {
    const res = await query<{
      id: string;
      title: string;
      subtitle: string | null;
      badge_text: string | null;
      cta_text: string | null;
      cta_href: string | null;
      bg_gradient: string;
      image_url: string | null;
      area_slug: string | null;
      is_active: boolean;
      sort_order: number;
      created_at: string;
    }>(
      `INSERT INTO home_banners (title, subtitle, badge_text, cta_text, cta_href, bg_gradient, image_url, area_slug, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING
         id,
         title,
         subtitle,
         badge_text,
         cta_text,
         cta_href,
         bg_gradient,
         CASE
           WHEN image_url IS NULL OR image_url = '' THEN NULL
           WHEN image_url LIKE 'data:%' THEN '/api/media/banner/' || id::text
           ELSE image_url
         END AS image_url,
         area_slug,
         is_active,
         sort_order,
         created_at::text AS created_at`,
      [title, subtitle, badgeText, ctaText, ctaHref, bgGradient, imageUrl, areaSlug, sortOrder]
    );
    invalidateHomeBannersCache();
    const r = res.rows[0];
    return NextResponse.json(
      {
        ok: true,
        banner: {
          id: r.id,
          title: r.title,
          subtitle: r.subtitle,
          badgeText: r.badge_text,
          ctaText: r.cta_text ?? "Order Now",
          ctaHref: r.cta_href ?? "#restaurants-list",
          bgGradient: r.bg_gradient,
          imageUrl: r.image_url,
          areaSlug: r.area_slug,
          isActive: r.is_active,
          sortOrder: r.sort_order,
          createdAt: r.created_at,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not create banner." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { id?: unknown; isActive?: unknown };
  try {
    body = (await request.json()) as { id?: unknown; isActive?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (typeof body.id !== "string" || typeof body.isActive !== "boolean") {
    return NextResponse.json({ error: "Invalid banner update." }, { status: 400 });
  }

  try {
    await query(`UPDATE home_banners SET is_active = $1 WHERE id = $2`, [
      body.isActive,
      body.id,
    ]);
    invalidateHomeBannersCache();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Could not update banner." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return NextResponse.json({ error: "Banner ID required." }, { status: 400 });
  }

  try {
    await query(`DELETE FROM home_banners WHERE id = $1`, [id]);
    invalidateHomeBannersCache();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Could not delete banner." },
      { status: 500 }
    );
  }
}
