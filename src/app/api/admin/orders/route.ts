import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { query } from "@/lib/db";

export interface AdminOrderItem {
  itemName: string;
  quantity: number;
  unitPricePkr: number;
  lineTotalPkr: number;
}

export interface AdminOrderRecord {
  id: string;
  orderCode: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  restaurantPhone: string;
  areaName: string;
  shopCode: string | null;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  distanceKm: number | null;
  customerLat: number | null;
  customerLng: number | null;
  notes: string | null;
  deliveryFeePkr: number;
  packagingFeePkr: number;
  discountPkr: number;
  promoCode: string | null;
  totalPkr: number;
  paymentMethod: string;
  paymentTid: string | null;
  scheduledFor: string | null;
  cancelReason: string | null;
  items: AdminOrderItem[];
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const ordersRes = await query<{
      id: string;
      order_code: string;
      status: string;
      created_at: string;
      updated_at: string;
      restaurant_id: string;
      restaurant_name: string;
      restaurant_slug: string;
      restaurant_phone: string | null;
      area_name: string | null;
      shop_code: string | null;
      customer_name: string;
      customer_phone: string;
      delivery_address: string;
      distance_km: number | null;
      customer_lat: number | null;
      customer_lng: number | null;
      notes: string | null;
      delivery_fee_pkr: number;
      packaging_fee_pkr: number | null;
      discount_pkr: number;
      promo_code: string | null;
      total_pkr: number;
      payment_method: string | null;
      payment_tid: string | null;
      scheduled_for: string | null;
      cancel_reason: string | null;
    }>(
      `SELECT
         o.id,
         o.order_code,
         o.status,
         o.created_at,
         o.updated_at,
         o.restaurant_id,
         r.name AS restaurant_name,
         r.slug AS restaurant_slug,
         r.phone AS restaurant_phone,
         a.name AS area_name,
         r.shop_code,
         o.customer_name,
         o.customer_phone,
         o.delivery_address,
         o.distance_km,
         o.customer_lat,
         o.customer_lng,
         o.notes,
         o.delivery_fee_pkr,
         o.packaging_fee_pkr,
         o.discount_pkr,
         o.promo_code,
         o.total_pkr,
         o.payment_method,
         o.payment_tid,
         o.scheduled_for,
         o.cancel_reason
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurant_id
       LEFT JOIN areas a ON a.id = r.area_id
       WHERE (o.created_at AT TIME ZONE 'Asia/Karachi')::date = (NOW() AT TIME ZONE 'Asia/Karachi')::date
       ORDER BY o.created_at DESC
       LIMIT 250`
    );

    const orderIds = ordersRes.rows.map((o) => o.id);
    const itemsByOrderId = new Map<string, AdminOrderItem[]>();

    if (orderIds.length > 0) {
      const itemsRes = await query<{
        order_id: string;
        item_name: string;
        quantity: number;
        unit_price_pkr: number;
        line_total_pkr: number;
      }>(
        `SELECT order_id, item_name, quantity, unit_price_pkr,
                (unit_price_pkr * quantity)::int AS line_total_pkr
         FROM order_items
         WHERE order_id = ANY($1::uuid[])
         ORDER BY id ASC`,
        [orderIds]
      );

      for (const row of itemsRes.rows) {
        const list = itemsByOrderId.get(row.order_id) ?? [];
        list.push({
          itemName: row.item_name,
          quantity: Number(row.quantity) || 1,
          unitPricePkr: Number(row.unit_price_pkr) || 0,
          lineTotalPkr: Number(row.line_total_pkr) || 0,
        });
        itemsByOrderId.set(row.order_id, list);
      }
    }

    const orders: AdminOrderRecord[] = ordersRes.rows.map((o) => ({
      id: o.id,
      orderCode: o.order_code,
      status: o.status,
      createdAt: o.created_at,
      updatedAt: o.updated_at,
      restaurantId: o.restaurant_id,
      restaurantName: o.restaurant_name,
      restaurantSlug: o.restaurant_slug,
      restaurantPhone: o.restaurant_phone ?? "",
      areaName: o.area_name ?? "",
      shopCode: o.shop_code,
      customerName: o.customer_name,
      customerPhone: o.customer_phone,
      deliveryAddress: o.delivery_address,
      distanceKm: o.distance_km !== null ? Number(o.distance_km) : null,
      customerLat: o.customer_lat !== null ? Number(o.customer_lat) : null,
      customerLng: o.customer_lng !== null ? Number(o.customer_lng) : null,
      notes: o.notes,
      deliveryFeePkr: Number(o.delivery_fee_pkr) || 0,
      packagingFeePkr: Number(o.packaging_fee_pkr) || 0,
      discountPkr: Number(o.discount_pkr) || 0,
      promoCode: o.promo_code,
      totalPkr: Number(o.total_pkr) || 0,
      paymentMethod: o.payment_method ?? "cod",
      paymentTid: o.payment_tid,
      scheduledFor: o.scheduled_for,
      cancelReason: o.cancel_reason,
      items: itemsByOrderId.get(o.id) ?? [],
    }));

    return NextResponse.json(
      { orders },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Admin orders fetch error:", err);
    return NextResponse.json(
      { error: "Could not load orders." },
      { status: 500 }
    );
  }
}
