import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { query } from "@/lib/db";

export interface AdminRestaurant {
  id: string;
  name: string;
  slug: string;
  areaName: string;
  phone: string;
  deliveryTimeMins: number;
  offerText: string | null;
  isActive: boolean;
  isSponsored: boolean;
  sponsorExpiresAt: string | null;
  createdAt: string;
  menuCount: number;
  orderCount: number;
}

export interface AdminSubscriptionRequest {
  id: string;
  restaurantId: string;
  restaurantName: string;
  areaName: string;
  amountPkr: number;
  transactionId: string;
  status: string;
  createdAt: string;
}

export interface AdminPromotionRequest {
  id: string;
  restaurantId: string;
  restaurantName: string;
  areaName: string;
  packageKey: string;
  days: number;
  amountPkr: number;
  transactionId: string;
  status: string;
  createdAt: string;
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [restaurantsRes, subsRes, promosRes] = await Promise.all([
      query<{
        id: string;
        name: string;
        slug: string;
        area_name: string;
        phone: string;
        delivery_time_mins: number;
        offer_text: string | null;
        is_active: boolean;
        is_sponsored: boolean;
        sponsor_expires_at: string | null;
        created_at: string;
        menu_count: number;
        order_count: number;
      }>(
        `SELECT
          r.id,
          r.name,
          r.slug,
          a.name AS area_name,
          r.phone,
          r.delivery_time_mins,
          r.offer_text,
          r.is_active,
          (r.is_sponsored AND r.sponsor_expires_at > NOW()) AS is_sponsored,
          r.sponsor_expires_at::text AS sponsor_expires_at,
          r.created_at::text AS created_at,
          COUNT(DISTINCT m.id)::int AS menu_count,
          COUNT(DISTINCT o.id)::int AS order_count
        FROM restaurants r
        INNER JOIN areas a ON a.id = r.area_id
        LEFT JOIN menu_items m ON m.restaurant_id = r.id
        LEFT JOIN orders o ON o.restaurant_id = r.id
        GROUP BY r.id, a.name
        ORDER BY r.is_active ASC, r.created_at DESC`
      ),
      query<{
        id: string;
        restaurant_id: string;
        restaurant_name: string;
        area_name: string;
        amount_pkr: number;
        transaction_id: string;
        status: string;
        created_at: string;
      }>(
        `SELECT
          s.id,
          s.restaurant_id,
          r.name AS restaurant_name,
          a.name AS area_name,
          s.amount_pkr,
          s.transaction_id,
          s.status,
          s.created_at::text AS created_at
        FROM subscription_requests s
        INNER JOIN restaurants r ON r.id = s.restaurant_id
        INNER JOIN areas a ON a.id = r.area_id
        ORDER BY s.created_at DESC
        LIMIT 50`
      ),
      query<{
        id: string;
        restaurant_id: string;
        restaurant_name: string;
        area_name: string;
        package_key: string;
        days: number;
        amount_pkr: number;
        transaction_id: string;
        status: string;
        created_at: string;
      }>(
        `SELECT
          p.id,
          p.restaurant_id,
          r.name AS restaurant_name,
          a.name AS area_name,
          p.package_key,
          p.days,
          p.amount_pkr,
          p.transaction_id,
          p.status,
          p.created_at::text AS created_at
        FROM promotion_requests p
        INNER JOIN restaurants r ON r.id = p.restaurant_id
        INNER JOIN areas a ON a.id = r.area_id
        ORDER BY p.created_at DESC
        LIMIT 50`
      ),
    ]);

    return NextResponse.json({
      restaurants: restaurantsRes.rows.map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        areaName: r.area_name,
        phone: r.phone,
        deliveryTimeMins: r.delivery_time_mins,
        offerText: r.offer_text,
        isActive: r.is_active,
        isSponsored: r.is_sponsored,
        sponsorExpiresAt: r.sponsor_expires_at,
        createdAt: r.created_at,
        menuCount: r.menu_count,
        orderCount: r.order_count,
      })),
      subscriptions: subsRes.rows.map((s) => ({
        id: s.id,
        restaurantId: s.restaurant_id,
        restaurantName: s.restaurant_name,
        areaName: s.area_name,
        amountPkr: s.amount_pkr,
        transactionId: s.transaction_id,
        status: s.status,
        createdAt: s.created_at,
      })),
      promotions: promosRes.rows.map((p) => ({
        id: p.id,
        restaurantId: p.restaurant_id,
        restaurantName: p.restaurant_name,
        areaName: p.area_name,
        packageKey: p.package_key,
        days: p.days,
        amountPkr: p.amount_pkr,
        transactionId: p.transaction_id,
        status: p.status,
        createdAt: p.created_at,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load admin overview." },
      { status: 500 }
    );
  }
}
