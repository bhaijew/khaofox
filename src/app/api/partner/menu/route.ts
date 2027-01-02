import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";

import {
  invalidateRestaurantCache,
  normalizeAddonsConfig,
  normalizeVariantsConfig,
  type ProductAddonsConfig,
  type ProductVariantOption,
} from "@/lib/restaurants";

export interface PartnerMenuItem {
  id: string;
  name: string;
  category: string;
  pricePkr: number;
  description: string | null;
  imageUrl: string | null;
  isDeal: boolean;
  variants: ProductVariantOption[];
  addonsConfig: ProductAddonsConfig;
  isAvailable: boolean;
}

interface MenuRow {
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
}

const SAFE_IMAGE_DATA_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE_DATA_LEN = 1_100_000;

export function isValidDishImageUrl(value: unknown): value is string | null {
  if (value === null || value === "" || value === undefined) return true;
  if (typeof value !== "string") return false;
  if (value.startsWith("/")) return value.length <= 300;
  if (value.startsWith("data:image/")) {
    return value.length <= MAX_IMAGE_DATA_LEN && SAFE_IMAGE_DATA_RE.test(value);
  }
  return false;
}

export async function GET() {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await query<MenuRow>(
      `SELECT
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
        is_available
       FROM menu_items
       WHERE restaurant_id = $1
       ORDER BY is_deal DESC, category ASC, name ASC`,
      [session.restaurantId]
    );

    return NextResponse.json({
      items: result.rows.map((r) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        pricePkr: r.price_pkr,
        description: r.description,
        imageUrl: r.image_url,
        isDeal: Boolean(r.is_deal),
        variants: normalizeVariantsConfig(r.variants_config),
        addonsConfig: normalizeAddonsConfig(r.addons_config),
        isAvailable: r.is_available,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load menu items." },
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
  const rawOriginalPrice = Number((body as { originalPricePkr?: unknown }).originalPricePkr);
  const originalPricePkr =
    Number.isFinite(rawOriginalPrice) && rawOriginalPrice > pricePkr && rawOriginalPrice <= 200_000
      ? Math.round(rawOriginalPrice)
      : null;
  const variants = normalizeVariantsConfig(body.variants);
  const addonsConfig = normalizeAddonsConfig(
    body.addonsConfig as Partial<ProductAddonsConfig> | undefined
  );

  try {
    const result = await query<MenuRow>(
      `INSERT INTO menu_items (restaurant_id, name, category, price_pkr, original_price_pkr, description, image_url, is_deal, variants_config, addons_config)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb)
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
        session.restaurantId,
        name,
        category,
        pricePkr,
        originalPricePkr,
        description,
        imageUrl,
        isDeal,
        JSON.stringify(variants),
        JSON.stringify(addonsConfig),
      ]
    );

    const row = result.rows[0];
    invalidateRestaurantCache(session.restaurantSlug);
    return NextResponse.json(
      {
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
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not add menu item." },
      { status: 500 }
    );
  }
}
