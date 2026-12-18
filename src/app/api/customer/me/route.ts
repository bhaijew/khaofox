import { NextResponse } from "next/server";
import { CUSTOMER_COOKIE_NAME, getCustomerSession } from "@/lib/customer-auth";
import { query } from "@/lib/db";

export interface CustomerPastOrder {
  id: string;
  orderCode: string;
  restaurantName: string;
  restaurantSlug: string;
  areaSlug: string;
  totalPkr: number;
  status: string;
  createdAt: string;
  items: Array<{ menuItemId: string | null; itemName: string; quantity: number }>;
}

export interface CustomerReviewItem {
  id: string;
  restaurantName: string;
  restaurantSlug: string;
  areaSlug: string;
  rating: number;
  comment: string | null;
  partnerReply: string | null;
  partnerRepliedAt: string | null;
  customerReply: string | null;
  customerRepliedAt: string | null;
  createdAt: string;
}

export async function GET() {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ customer: null, orders: [] });
  }

  try {
    const userCheck = await query<{
      is_blocked: boolean;
      has_custom_password: boolean;
    }>(
      `UPDATE customers
       SET last_seen_at = NOW()
       WHERE id = $1
       RETURNING COALESCE(is_blocked, FALSE) AS is_blocked,
                 COALESCE(has_custom_password, FALSE) AS has_custom_password`,
      [session.customerId]
    );

    if (userCheck.rows.length === 0 || userCheck.rows[0].is_blocked) {
      const blockedRes = NextResponse.json({
        customer: null,
        orders: [],
        blocked: Boolean(userCheck.rows[0]?.is_blocked),
      });
      blockedRes.cookies.set(CUSTOMER_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
      });
      return blockedRes;
    }

    const [result, reviewsResult] = await Promise.all([
      query<{
        id: string;
        order_code: string;
        restaurant_name: string;
        restaurant_slug: string;
        area_slug: string;
        total_pkr: number;
        status: string;
        created_at: string;
        items: Array<{ menuItemId: string | null; itemName: string; quantity: number }>;
      }>(
        `SELECT
          o.id,
          o.order_code,
          r.name AS restaurant_name,
          r.slug AS restaurant_slug,
          a.slug AS area_slug,
          o.total_pkr,
          o.status,
          o.created_at::text AS created_at,
          COALESCE(
            JSON_AGG(
              JSON_BUILD_OBJECT('menuItemId', oi.menu_item_id, 'itemName', oi.item_name, 'quantity', oi.quantity)
            ) FILTER (WHERE oi.id IS NOT NULL),
            '[]'
          ) AS items
        FROM orders o
        INNER JOIN restaurants r ON r.id = o.restaurant_id
        INNER JOIN areas a ON a.id = r.area_id
        LEFT JOIN order_items oi ON oi.order_id = o.id
        WHERE o.customer_id = $1
        GROUP BY o.id, r.name, r.slug, a.slug
        ORDER BY o.created_at DESC
        LIMIT 25`,
        [session.customerId]
      ),
      query<{
        id: string;
        restaurant_name: string;
        restaurant_slug: string;
        area_slug: string;
        rating: number;
        comment: string | null;
        partner_reply: string | null;
        partner_replied_at: string | null;
        customer_reply: string | null;
        customer_replied_at: string | null;
        created_at: string;
      }>(
        `SELECT
          rv.id,
          r.name AS restaurant_name,
          r.slug AS restaurant_slug,
          a.slug AS area_slug,
          rv.rating,
          rv.comment,
          rv.partner_reply,
          rv.partner_replied_at::text AS partner_replied_at,
          rv.customer_reply,
          rv.customer_replied_at::text AS customer_replied_at,
          rv.created_at::text AS created_at
        FROM reviews rv
        INNER JOIN restaurants r ON r.id = rv.restaurant_id
        INNER JOIN areas a ON a.id = r.area_id
        WHERE rv.customer_id = $1
        ORDER BY COALESCE(rv.partner_replied_at, rv.created_at) DESC
        LIMIT 25`,
        [session.customerId]
      ),
    ]);

    return NextResponse.json({
      customer: {
        customerId: session.customerId,
        name: session.name,
        phone: session.phone,
        email: session.email,
        defaultAddress: session.defaultAddress,
        hasCustomPassword: Boolean(userCheck.rows[0].has_custom_password),
      },
      orders: result.rows.map((r) => ({
        id: r.id,
        orderCode: r.order_code,
        restaurantName: r.restaurant_name,
        restaurantSlug: r.restaurant_slug,
        areaSlug: r.area_slug,
        totalPkr: r.total_pkr,
        status: r.status,
        createdAt: r.created_at,
        items: r.items ?? [],
      })),
      reviews: reviewsResult.rows.map((rv) => ({
        id: rv.id,
        restaurantName: rv.restaurant_name,
        restaurantSlug: rv.restaurant_slug,
        areaSlug: rv.area_slug,
        rating: rv.rating,
        comment: rv.comment,
        partnerReply: rv.partner_reply ?? null,
        partnerRepliedAt: rv.partner_replied_at ?? null,
        customerReply: rv.customer_reply ?? null,
        customerRepliedAt: rv.customer_replied_at ?? null,
        createdAt: rv.created_at,
      })),
    });
  } catch {
    return NextResponse.json({
      customer: {
        customerId: session.customerId,
        name: session.name,
        phone: session.phone,
        email: session.email,
        defaultAddress: session.defaultAddress,
        hasCustomPassword: true,
      },
      orders: [],
      reviews: [],
    });
  }
}
