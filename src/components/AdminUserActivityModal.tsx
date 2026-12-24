"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  LogIn,
  ShieldAlert,
  ShoppingBag,
  ShoppingCart,
  X,
  XCircle,
} from "lucide-react";
import type {
  AdminUserActivityItem,
  AdminUserOrderSummary,
} from "@/app/api/admin/users/[id]/activity/route";

interface AdminUserActivityModalProps {
  userId: string;
  userName: string;
  onClose: () => void;
  onBlockChanged?: () => void;
}

interface UserActivityDetail {
  id: string;
  name: string;
  phone: string;
  email: string;
  defaultAddress: string | null;
  isBlocked: boolean;
  isTempBlocked: boolean;
  tempBlockedUntil: string | null;
  blockReason: string | null;
  lastSeenAt: string | null;
  isOnline: boolean;
  createdAt: string;
  cancelled30d: number;
  totalCancelled: number;
}

function formatPkt(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-PK", {
      timeZone: "Asia/Karachi",
      day: "2-digit",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return iso;
  }
}

function getEventBadge(eventType: string) {
  switch (eventType) {
    case "cart_add":
      return {
        label: "Cart Add",
        icon: ShoppingCart,
        cls: "bg-amber-50 text-amber-800 border-amber-200",
        dot: "bg-amber-500",
      };
    case "order_placed":
      return {
        label: "Order Placed",
        icon: ShoppingBag,
        cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
        dot: "bg-emerald-500",
      };
    case "order_cancelled":
      return {
        label: "Cancelled",
        icon: XCircle,
        cls: "bg-rose-50 text-[#E4002B] border-rose-200",
        dot: "bg-[#E4002B]",
      };
    case "auto_blocked":
      return {
        label: "Auto Temp-Blocked",
        icon: ShieldAlert,
        cls: "bg-rose-100 text-rose-900 border-rose-300",
        dot: "bg-rose-600",
      };
    case "admin_unblocked":
      return {
        label: "Admin Unblocked",
        icon: CheckCircle2,
        cls: "bg-emerald-100 text-emerald-900 border-emerald-300",
        dot: "bg-emerald-600",
      };
    case "login":
      return {
        label: "Login",
        icon: LogIn,
        cls: "bg-indigo-50 text-indigo-800 border-indigo-200",
        dot: "bg-indigo-500",
      };
    default:
      return {
        label: "Site Visit",
        icon: Eye,
        cls: "bg-zinc-100 text-zinc-700 border-zinc-200",
        dot: "bg-zinc-500",
      };
  }
}

export function AdminUserActivityModal({
  userId,
  userName,
  onClose,
  onBlockChanged,
}: AdminUserActivityModalProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<UserActivityDetail | null>(null);
  const [activities, setActivities] = useState<AdminUserActivityItem[]>([]);
  const [orders, setOrders] = useState<AdminUserOrderSummary[]>([]);
  const [tab, setTab] = useState<"all" | "visit" | "cart_add" | "order" | "cancel">("all");
  const [savingBlock, setSavingBlock] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/admin/users/${encodeURIComponent(userId)}/activity`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const data = (await res.json()) as {
          user?: UserActivityDetail;
          activities?: AdminUserActivityItem[];
          orders?: AdminUserOrderSummary[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !data.user) {
          setError(data.error ?? "Could not load user activity.");
          return;
        }
        setUser(data.user);
        setActivities(data.activities ?? []);
        setOrders(data.orders ?? []);
      })
      .catch(() => {
        if (active) setError("Network error while loading user activity.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const filteredActivities = activities.filter((a) => {
    if (tab === "all") return true;
    if (tab === "visit") return a.eventType === "visit" || a.eventType === "login";
    if (tab === "cart_add") return a.eventType === "cart_add";
    if (tab === "order") return a.eventType === "order_placed";
    if (tab === "cancel") {
      return (
        a.eventType === "order_cancelled" ||
        a.eventType === "auto_blocked" ||
        a.eventType === "admin_unblocked"
      );
    }
    return true;
  });

  async function handleToggleBlock(nextBlocked: boolean) {
    if (!user) return;
    setSavingBlock(true);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isBlocked: nextBlocked }),
      });
      if (res.ok) {
        setUser((prev) =>
          prev
            ? {
                ...prev,
                isBlocked: nextBlocked,
                isTempBlocked: nextBlocked ? prev.isTempBlocked : false,
                tempBlockedUntil: nextBlocked ? prev.tempBlockedUntil : null,
                blockReason: nextBlocked ? "Blocked by Super Admin" : null,
              }
            : prev
        );
        onBlockChanged?.();
      }
    } finally {
      setSavingBlock(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-user-activity-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-[#E4002B]">
              <Activity className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="admin-user-activity-title"
                className="truncate text-sm font-extrabold text-zinc-900 sm:text-base"
              >
                Customer Activity • {user?.name ?? userName}
              </h2>
              <p className="truncate text-[11px] text-zinc-500">
                {user
                  ? `${user.phone} • ${
                      user.isOnline
                        ? "Online Now"
                        : `Last seen ${formatPkt(user.lastSeenAt)}`
                    }`
                  : "Loading timeline..."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close activity modal"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {loading ? (
            <div className="flex items-center justify-center py-14 text-xs font-semibold text-zinc-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#E4002B]" />
              Loading customer activity timeline...
            </div>
          ) : error || !user ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800">
              {error ?? "User activity unavailable."}
            </div>
          ) : (
            <>
              {/* Summary Strip + 3-Cancel Auto-Block Status */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                  <p className="text-[10px] font-bold text-zinc-400 uppercase">
                    Last Returned
                  </p>
                  <p className="mt-0.5 text-xs font-extrabold text-zinc-900">
                    {user.isOnline ? "🟢 Online Now" : formatPkt(user.lastSeenAt)}
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                  <p className="text-[10px] font-bold text-zinc-400 uppercase">
                    Total Orders
                  </p>
                  <p className="mt-0.5 text-sm font-extrabold text-zinc-900">
                    {orders.length}
                  </p>
                </div>
                <div
                  className={`rounded-xl border p-3 ${
                    user.cancelled30d >= 3
                      ? "border-rose-300 bg-rose-50"
                      : user.cancelled30d > 0
                      ? "border-amber-200 bg-amber-50/70"
                      : "border-zinc-200 bg-zinc-50"
                  }`}
                >
                  <p className="text-[10px] font-bold text-zinc-500 uppercase">
                    Cancels (30d)
                  </p>
                  <p
                    className={`mt-0.5 text-sm font-extrabold ${
                      user.cancelled30d >= 3
                        ? "text-[#E4002B]"
                        : user.cancelled30d > 0
                        ? "text-amber-700"
                        : "text-emerald-700"
                    }`}
                  >
                    {user.cancelled30d} / 3
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                  <p className="text-[10px] font-bold text-zinc-400 uppercase">
                    Account Status
                  </p>
                  <p
                    className={`mt-0.5 text-xs font-extrabold ${
                      user.isBlocked || user.isTempBlocked
                        ? "text-[#E4002B]"
                        : "text-emerald-700"
                    }`}
                  >
                    {user.isBlocked
                      ? "Blocked"
                      : user.isTempBlocked
                      ? "Temp Blocked (48h)"
                      : "Active"}
                  </p>
                </div>
              </div>

              {(user.isTempBlocked || user.isBlocked) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
                  <div className="min-w-0">
                    <p className="font-extrabold">
                      {user.isBlocked
                        ? "Permanently Blocked by Super Admin"
                        : `Auto Temporary Block active until ${formatPkt(user.tempBlockedUntil)} PKT`}
                    </p>
                    {user.blockReason && (
                      <p className="mt-0.5 text-[11px] text-rose-700">
                        {user.blockReason}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={savingBlock}
                    onClick={() => void handleToggleBlock(false)}
                    className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {savingBlock ? "Updating..." : "Unblock Now"}
                  </button>
                </div>
              )}

              {/* Activity Filter Tabs */}
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
                {(
                  [
                    { id: "all", label: `All Activity (${activities.length})` },
                    { id: "visit", label: "Visits / Returns" },
                    { id: "cart_add", label: "Added to Cart" },
                    { id: "order", label: "Orders" },
                    { id: "cancel", label: "Cancels & Blocks" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      tab === t.id
                        ? "bg-[#E4002B] text-white"
                        : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Activity Timeline List */}
              {filteredActivities.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/70 p-6 text-center text-xs text-zinc-500">
                  No recorded activity in this filter yet. New visits, cart additions, orders, and cancellations appear here automatically in real time.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredActivities.map((item) => {
                    const b = getEventBadge(item.eventType);
                    const Icon = b.icon;
                    return (
                      <div
                        key={item.id}
                        className="flex items-start gap-3 rounded-xl border border-zinc-200/80 bg-white p-3"
                      >
                        <span
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${b.cls}`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${b.cls}`}
                            >
                              {b.label}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-zinc-400">
                              <Clock className="h-3 w-3" />
                              {formatPkt(item.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1 break-words text-xs font-semibold text-zinc-800">
                            {item.summary}
                          </p>
                          {item.path && (
                            <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-400">
                              {item.path}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Recent Orders History */}
              {orders.length > 0 && (
                <div className="border-t border-zinc-200 pt-3">
                  <h3 className="text-xs font-extrabold tracking-wide text-zinc-500 uppercase">
                    Recent Orders ({orders.length})
                  </h3>
                  <div className="mt-2 space-y-2">
                    {orders.slice(0, 8).map((o) => (
                      <div
                        key={o.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-extrabold text-zinc-900">
                            <span className="font-mono text-[#E4002B]">
                              {o.orderCode}
                            </span>{" "}
                            • {o.restaurantName}
                          </p>
                          <p className="truncate text-[11px] text-zinc-600">
                            {o.itemsSummary || "Order items"}
                          </p>
                          {o.cancelReason && (
                            <p className="text-[10.5px] font-semibold text-rose-700">
                              Cancel reason: {o.cancelReason}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-extrabold text-zinc-900">
                            Rs. {o.totalPkr.toLocaleString()}
                          </p>
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                              o.status === "cancelled"
                                ? "bg-rose-100 text-[#E4002B]"
                                : o.status === "delivered"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {o.status.replaceAll("_", " ")}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-white px-4 py-3 sm:px-6">
          {user && !user.isBlocked && !user.isTempBlocked ? (
            <button
              type="button"
              disabled={savingBlock}
              onClick={() => void handleToggleBlock(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-[#E4002B] hover:bg-rose-100 disabled:opacity-50"
            >
              <Ban className="h-3.5 w-3.5" />
              <span>{savingBlock ? "Blocking..." : "Block User"}</span>
            </button>
          ) : (
            <span className="text-[11px] font-semibold text-zinc-400">
              Auto-block rule: 3 cancelled orders = 48h temp block
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold text-white hover:bg-zinc-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
