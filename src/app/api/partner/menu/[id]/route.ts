import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { invalidateMediaCache } from "@/lib/media-fetch";
import {
  invalidateRestaurantCache,
  normalizeAddonsConfig,
  normalizeVariantsConfig,
  type ProductAddonsConfig,
} from "@/lib/restaurants";
import { isValidDishImageUrl } from "../route";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: {
    isAvailable?: unknown;
    name?: unknown;
    category?: unknown;
    pricePkr?: unknown;
    description?: unknown;
    imageUrl?: unknown;
    isDeal?: unknown;
    variants?: unknown;
    addonsConfig?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Availability toggle only
  if (typeof body.isAvailable === "boolean" && body.name === undefined) {
    try {
      const result = await query(
        `UPDATE menu_items
         SET is_available = $1
         WHERE id = $2 AND restaurant_id = $3
         RETURNING id`,
        [body.isAvailable, id, session.restaurantId]
      );
      if (result.rowCount === 0) {
        return NextResponse.json({ error: "Item not found." }, { status: 404 });
      }
      invalidateRestaurantCache(session.restaurantSlug);
      return NextResponse.json({ ok: true, id, isAvailable: body.isAvailable });
    } catch {
      return NextResponse.json(
        { error: "Could not update item." },
        { status: 500 }
      );
    }
  }

  // Full edit (name, category, pricePkr, description, imageUrl)
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const description =
    typeof body.description === "string" && body.description.trim().length > 0
      ? body.description.trim().slice(0, 300)
      : null;
  const pricePkr =
    typeof body.pricePkr === "number" ? Math.round(body.pricePkr) : -1;

  if (
    name.length < 2 ||
    name.length > 150 ||
    category.length < 2 ||
    category.length > 60 ||
    !Number.isFinite(pricePkr) ||
    pricePkr < 0 ||
    pricePkr > 100_000
  ) {
    return NextResponse.json(
      { error: "Please enter valid dish name, category, and PKR price." },
      { status: 400 }
    );
  }

  if (!isValidDishImageUrl(body.imageUrl)) {
    return NextResponse.json(
      { error: "Dish photo must be a valid PNG/JPG/WebP image (under 750KB)." },
      { status: 400 }
    );
  }

  const imageUrl =
    typeof body.imageUrl === "string" && body.imageUrl ? body.imageUrl : null;
  const isDeal = body.isDeal === true;
  const variants = normalizeVariantsConfig(body.variants);
  const addonsConfig = normalizeAddonsConfig(
    body.addonsConfig as Partial<ProductAddonsConfig> | undefined
  );

  try {
    const result = await query<{
      id: string;
      name: string;
      category: string;
      price_pkr: number;
      description: string | null;
      image_url: string | null;
      is_deal: boolean;
      variants_config: unknown;
      addons_config: Partial<ProductAddonsConfig> | null;
      is_available: boolean;
    }>(
      `UPDATE menu_items
       SET name = $1,
           category = $2,
           price_pkr = $3,
           description = $4,
           image_url = CASE WHEN $5::text LIKE '/api/media/%' THEN image_url ELSE $5 END,
           is_deal = $6,
           variants_config = $7::jsonb,
           addons_config = $8::jsonb
       WHERE id = $9 AND restaurant_id = $10
       RETURNING
         id,
         name,
         category,
         price_pkr,
         description,
         CASE
           WHEN image_url IS NULL OR image_url = '' THEN NULL
           WHEN image_url LIKE 'data:%' THEN '/api/media/menu/' || id::text
           ELSE image_url
         END AS image_url,
         is_deal,
         variants_config,
         addons_config,
         is_available`,
      [
        name,
        category,
        pricePkr,
        description,
        imageUrl,
        isDeal,
        JSON.stringify(variants),
        JSON.stringify(addonsConfig),
        id,
        session.restaurantId,
      ]
    );

    if (result.rowCount === 0) {
      return NextResponse.json({ error: "Item not found." }, { status: 404 });
    }

    const row = result.rows[0];
    if (imageUrl === null || !imageUrl.startsWith("/api/media/")) {
      invalidateMediaCache(`menu:${id}`);
    }
    invalidateRestaurantCache(session.restaurantSlug);
    return NextResponse.json({
      ok: true,
      item: {
        id: row.id,
        name: row.name,
        category: row.category,
        pricePkr: row.price_pkr,
        description: row.description,
        imageUrl: row.image_url,
        isDeal: Boolean(row.is_deal),
        variants: normalizeVariantsConfig(row.variants_config),
        addonsConfig: normalizeAddonsConfig(row.addons_config),
        isAvailable: row.is_available,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Could not update menu item." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  try {
    const result = await query(
      `DELETE FROM menu_items
       WHERE id = $1 AND restaurant_id = $2
       RETURNING id`,
      [id, session.restaurantId]
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ error: "Item not found." }, { status: 404 });
    }
    invalidateRestaurantCache(session.restaurantSlug);
    return NextResponse.json({ ok: true, id });
  } catch {
    return NextResponse.json(
      { error: "Could not delete item." },
      { status: 500 }
    );
  }
}
