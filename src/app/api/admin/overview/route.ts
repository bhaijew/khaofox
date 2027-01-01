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
  onlinePaymentAllowed: boolean;
  onlinePaymentEnabled: boolean;
  dineInDealActive: boolean;
  dineInDealExpiresAt: string | null;
  taxAgreementAccepted: boolean;
  taxAgreementAcceptedAt: string | null;
  taxAgreementOwnerName: string | null;
  taxAgreementCnic: string | null;
  taxAgreementIp: string | null;
  taxAgreementVersion: string;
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

export interface AdminUser {
  id: string;
  name: string;
  phone: string;
  email: string;
  defaultAddress: string | null;
  isBlocked: boolean;
  isTempBlocked: boolean;
  tempBlockedUntil: string | null;
  blockReason: string | null;
  cancelledCount: number;
  activityCount: number;
  isOnline: boolean;
  lastSeenAt: string | null;
  createdAt: string;
  orderCount: number;
  totalSpentPkr: number;
  loginMethod: "WhatsApp" | "Email";
}

export interface AdminLiveVisitors {
  totalOnline: number;
  loggedInOnline: number;
  guestOnline: number;
  activePages: Array<{ path: string; count: number }>;
}

export interface AdminDeletionRequest {
  id: string;
  restaurantId: string;
  restaurantName: string;
  areaName: string;
  phone: string;
  menuCount: number;
  orderCount: number;
  reason: string | null;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [
      restaurantsRes,
      subsRes,
      promosRes,
      usersRes,
      visitorsRes,
      pagesRes,
      deletionsRes,
    ] = await Promise.all([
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
          online_payment_allowed: boolean | null;
          online_payment_enabled: boolean | null;
          dine_in_deal_active: boolean | null;
          dine_in_deal_expires_at: string | null;
          tax_agreement_accepted: boolean | null;
          tax_agreement_accepted_at: string | null;
          tax_agreement_owner_name: string | null;
          tax_agreement_cnic: string | null;
          tax_agreement_ip: string | null;
          tax_agreement_version: string | null;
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
            COALESCE(r.online_payment_allowed, FALSE) AS online_payment_allowed,
            COALESCE(r.online_payment_enabled, FALSE) AS online_payment_enabled,
            (COALESCE(r.dine_in_deal_enabled, FALSE) AND (r.dine_in_deal_expires_at IS NULL OR r.dine_in_deal_expires_at > NOW())) AS dine_in_deal_active,
            r.dine_in_deal_expires_at::text AS dine_in_deal_expires_at,
            COALESCE(r.tax_agreement_accepted, FALSE) AS tax_agreement_accepted,
            r.tax_agreement_accepted_at::text AS tax_agreement_accepted_at,
            r.tax_agreement_owner_name,
            r.tax_agreement_cnic,
            r.tax_agreement_ip,
            COALESCE(r.tax_agreement_version, 'v1.0') AS tax_agreement_version,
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
        query<{
          id: string;
          name: string;
          phone: string;
          email: string;
          default_address: string | null;
          is_blocked: boolean;
          temp_blocked_until: string | null;
          block_reason: string | null;
          is_online: boolean;
          last_seen_at: string | null;
          created_at: string;
          order_count: number;
          cancelled_count: number;
          activity_count: number;
          total_spent_pkr: number;
        }>(
          `SELECT
            c.id,
            c.name,
            c.phone,
            c.email,
            c.default_address,
            COALESCE(c.is_blocked, FALSE) AS is_blocked,
            c.temp_blocked_until::text AS temp_blocked_until,
            c.block_reason,
            (
              NOT COALESCE(c.is_blocked, FALSE)
              AND (
                c.last_seen_at >= NOW() - INTERVAL '90 seconds'
                OR EXISTS (
                  SELECT 1 FROM site_visitors sv
                  WHERE sv.customer_id = c.id
                    AND sv.last_seen_at >= NOW() - INTERVAL '90 seconds'
                )
              )
            ) AS is_online,
            c.last_seen_at::text AS last_seen_at,
            c.created_at::text AS created_at,
            COUNT(o.id)::int AS order_count,
            COUNT(o.id) FILTER (WHERE o.status = 'cancelled' AND o.created_at >= NOW() - INTERVAL '30 days')::int AS cancelled_count,
            (SELECT COUNT(*)::int FROM customer_activities ca WHERE ca.customer_id = c.id) AS activity_count,
            COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN o.total_pkr ELSE 0 END), 0)::int AS total_spent_pkr
          FROM customers c
          LEFT JOIN orders o ON o.customer_id = c.id
          GROUP BY c.id
          ORDER BY is_online DESC, c.last_seen_at DESC NULLS LAST, c.created_at DESC
          LIMIT 300`
        ),
        query<{
          total_online: number;
          logged_in_online: number;
        }>(
          `SELECT
            COUNT(*)::int AS total_online,
            COUNT(*) FILTER (WHERE customer_id IS NOT NULL)::int AS logged_in_online
          FROM site_visitors
          WHERE last_seen_at >= NOW() - INTERVAL '90 seconds'`
        ),
        query<{ current_path: string; cnt: number }>(
          `SELECT current_path, COUNT(*)::int AS cnt
          FROM site_visitors
          WHERE last_seen_at >= NOW() - INTERVAL '90 seconds'
          GROUP BY current_path
          ORDER BY cnt DESC, current_path ASC
          LIMIT 8`
        ),
        query<{
          id: string;
          restaurant_id: string;
          restaurant_name: string;
          area_name: string;
          phone: string;
          menu_count: number;
          order_count: number;
          reason: string | null;
          status: string;
          created_at: string;
          resolved_at: string | null;
        }>(
          `SELECT
            d.id,
            d.restaurant_id,
            r.name AS restaurant_name,
            a.name AS area_name,
            r.phone,
            (SELECT COUNT(*)::int FROM menu_items m WHERE m.restaurant_id = r.id) AS menu_count,
            (SELECT COUNT(*)::int FROM orders o WHERE o.restaurant_id = r.id) AS order_count,
            d.reason,
            d.status,
            d.created_at::text AS created_at,
            d.resolved_at::text AS resolved_at
          FROM deletion_requests d
          INNER JOIN restaurants r ON r.id = d.restaurant_id
          INNER JOIN areas a ON a.id = r.area_id
          WHERE d.status <> 'cancelled'
          ORDER BY (d.status = 'pending') DESC, d.created_at DESC
          LIMIT 50`
        ),
      ]);

    const totalOnline = visitorsRes.rows[0]?.total_online ?? 0;
    const loggedInOnline = visitorsRes.rows[0]?.logged_in_online ?? 0;
    const liveVisitors: AdminLiveVisitors = {
      totalOnline,
      loggedInOnline,
      guestOnline: Math.max(0, totalOnline - loggedInOnline),
      activePages: pagesRes.rows.map((p) => ({
        path: p.current_path,
        count: p.cnt,
      })),
    };

    const users: AdminUser[] = usersRes.rows.map((u) => {
      const isTempBlocked = Boolean(
        u.temp_blocked_until &&
          new Date(u.temp_blocked_until).getTime() > Date.now()
      );
      return {
        id: u.id,
        name: u.name,
        phone: u.phone,
        email: u.email,
        defaultAddress: u.default_address,
        isBlocked: Boolean(u.is_blocked),
        isTempBlocked,
        tempBlockedUntil: isTempBlocked ? u.temp_blocked_until : null,
        blockReason: u.block_reason ?? null,
        cancelledCount: u.cancelled_count ?? 0,
        activityCount: u.activity_count ?? 0,
        isOnline: Boolean(u.is_online),
        lastSeenAt: u.last_seen_at,
        createdAt: u.created_at,
        orderCount: u.order_count ?? 0,
        totalSpentPkr: u.total_spent_pkr ?? 0,
        loginMethod:
          u.email.endsWith("@whatsapp.khaofox.pk") ||
          u.email.endsWith("@whatsapp.zeelema.pk")
            ? "WhatsApp"
            : "Email",
      };
    });

    return NextResponse.json(
      {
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
          onlinePaymentAllowed: Boolean(r.online_payment_allowed),
          onlinePaymentEnabled: Boolean(r.online_payment_enabled),
          dineInDealActive: Boolean(r.dine_in_deal_active),
          dineInDealExpiresAt: r.dine_in_deal_expires_at,
          taxAgreementAccepted: Boolean(r.tax_agreement_accepted),
          taxAgreementAcceptedAt: r.tax_agreement_accepted_at,
          taxAgreementOwnerName: r.tax_agreement_owner_name,
          taxAgreementCnic: r.tax_agreement_cnic,
          taxAgreementIp: r.tax_agreement_ip,
          taxAgreementVersion: r.tax_agreement_version ?? "v1.0",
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
        users,
        liveVisitors,
        deletionRequests: deletionsRes.rows.map((d) => ({
          id: d.id,
          restaurantId: d.restaurant_id,
          restaurantName: d.restaurant_name,
          areaName: d.area_name,
          phone: d.phone,
          menuCount: d.menu_count ?? 0,
          orderCount: d.order_count ?? 0,
          reason: d.reason,
          status: d.status,
          createdAt: d.created_at,
          resolvedAt: d.resolved_at,
        })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not load admin overview." },
      { status: 500 }
    );
  }
}
