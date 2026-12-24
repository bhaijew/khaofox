"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Bike,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Hash,
  PackageCheck,
  Phone,
  Receipt,
  RefreshCw,
  Search,
  Store,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import { CircleLoader } from "@/components/CircleLoader";
import { OrderStatusPushButton } from "@/components/CustomerExtrasModal";

interface TrackedOrder {
  orderCode: string;
  status: string;
  cancelReason?: string | null;
  scheduledFor?: string | null;
  deliveryFeePkr?: number;
  packagingFeePkr?: number;
  totalPkr: number;
  createdAt: string;
  updatedAt: string;
  restaurantName: string;
  restaurantSlug: string;
  deliveryTimeMins: number;
  busyMode?: boolean;
  items: Array<{ itemName: string; quantity: number; unitPricePkr: number }>;
}

const STEPS = [
  {
    key: "pending",
    label: "Placed",
    title: "Order Received",
    subtitle: "Waiting for the kitchen to confirm your order.",
    icon: Clock,
  },
  {
    key: "accepted",
    label: "Accepted",
    title: "Kitchen Confirmed",
    subtitle: "Your order has been accepted and queued up!",
    icon: CheckCircle2,
  },
  {
    key: "preparing",
    label: "Cooking",
    title: "Freshly Preparing",
    subtitle: "Chefs are cooking your hot meal right now.",
    icon: UtensilsCrossed,
  },
  {
    key: "out_for_delivery",
    label: "On Way",
    title: "Out for Delivery",
    subtitle: "Rider is on the way to your doorstep!",
    icon: Bike,
  },
  {
    key: "delivered",
    label: "Delivered",
    title: "Order Delivered",
    subtitle: "Enjoy your meal! Thanks for ordering with Chaskbox.",
    icon: PackageCheck,
  },
] as const;

function TrackOrderContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") ?? "";
  const initialPhone = searchParams.get("phone") ?? "";

  const [code, setCode] = useState(initialCode);
  const [phone, setPhone] = useState(initialPhone);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lookupOrder = useCallback(async (orderCode: string, phoneNum: string) => {
    if (!orderCode.trim() || !phoneNum.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/orders/track?code=${encodeURIComponent(
          orderCode.trim()
        )}&phone=${encodeURIComponent(phoneNum.trim())}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        order?: TrackedOrder;
        error?: string;
      };
      if (!res.ok || !data.order) {
        setOrder(null);
        setError(data.error ?? "Order not found.");
        return;
      }
      setOrder((prev) => {
        if (
          prev &&
          prev.orderCode === data.order!.orderCode &&
          prev.status !== data.order!.status &&
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          try {
            new Notification(`Chaskbox Order ${data.order!.orderCode}`, {
              body: `${data.order!.restaurantName}: Status is now ${data.order!.status
                .replace(/_/g, " ")
                .toUpperCase()}`,
              icon: "/icons/chaskbox-app-192.png",
            });
          } catch {
            // Ignore notification errors
          }
        }
        return data.order!;
      });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialCode || !initialPhone) return;
    let active = true;
    fetch(
      `/api/orders/track?code=${encodeURIComponent(
        initialCode.trim()
      )}&phone=${encodeURIComponent(initialPhone.trim())}`,
      { cache: "no-store" }
    )
      .then((res) => res.json())
      .then((data: { order?: TrackedOrder; error?: string }) => {
        if (!active) return;
        if (data.order) {
          setOrder((prev) => {
            if (
              prev &&
              prev.orderCode === data.order!.orderCode &&
              prev.status !== data.order!.status &&
              typeof window !== "undefined" &&
              "Notification" in window &&
              Notification.permission === "granted"
            ) {
              try {
                new Notification(`Chaskbox Order ${data.order!.orderCode}`, {
                  body: `${data.order!.restaurantName}: Status is now ${data.order!.status
                    .replace(/_/g, " ")
                    .toUpperCase()}`,
                  icon: "/icons/chaskbox-app-192.png",
                });
              } catch {
                // Ignore
              }
            }
            return data.order!;
          });
          setError(null);
        } else {
          setError(data.error ?? "Order not found.");
        }
      })
      .catch(() => {
        if (active) setError("Network error. Please try again.");
      });

    return () => {
      active = false;
    };
  }, [initialCode, initialPhone]);

  // Auto-refresh live status every 15s when an active order is displayed
  useEffect(() => {
    if (
      !order ||
      order.status === "delivered" ||
      order.status === "cancelled"
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      void lookupOrder(order.orderCode, phone);
    }, 15_000);

    return () => window.clearInterval(timer);
  }, [order, phone, lookupOrder]);

  const currentStepIndex = order
    ? STEPS.findIndex((s) => s.key === order.status)
    : -1;
  const activeStepMeta =
    currentStepIndex >= 0 ? STEPS[currentStepIndex] : STEPS[0];
  const progressPct =
    currentStepIndex <= 0
      ? 0
      : Math.min(100, Math.round((currentStepIndex / (STEPS.length - 1)) * 100));

  const itemsSubtotal = order
    ? order.items.reduce(
        (sum, item) => sum + item.unitPricePkr * item.quantity,
        0
      )
    : 0;

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#FFF5EE] via-[#FFF9F4] to-[#FFE8D6]/60 text-[#111111]">
      {/* Soft Ambient Glass Glows */}
      <div className="pointer-events-none fixed -top-24 -left-24 h-72 w-72 rounded-full bg-rose-300/25 blur-3xl" />
      <div className="pointer-events-none fixed -right-24 bottom-12 h-80 w-80 rounded-full bg-amber-200/30 blur-3xl" />

      {/* Frosted Glass Sticky Header */}
      <header className="sticky top-0 z-20 border-b border-white/70 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex shrink-0 items-center">
            <Image
              src="/chaskbox-logo.png"
              alt="Chaskbox"
              width={150}
              height={46}
              priority
              className="h-9 w-auto object-contain sm:h-10"
            />
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white/90 px-3.5 py-1.5 text-xs font-bold text-zinc-700 shadow-2xs transition hover:border-rose-200 hover:bg-rose-50 hover:text-[#E4002B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-2xl px-4 py-7 sm:py-10">
        {/* Glass Search Card */}
        <div className="rounded-[28px] border border-white/85 bg-white/85 p-5 shadow-[0_14px_40px_rgba(225,29,72,0.08)] backdrop-blur-xl sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-[11px] font-extrabold text-[#E4002B] ring-1 ring-rose-200/80">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              Live Kitchen Tracking
            </span>
            {order &&
              order.status !== "delivered" &&
              order.status !== "cancelled" && (
                <button
                  type="button"
                  onClick={() => void lookupOrder(order.orderCode, phone)}
                  disabled={loading}
                  className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-600 transition hover:border-rose-200 hover:text-[#E4002B]"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${loading ? "animate-spin" : ""}`}
                  />
                  <span>Refresh</span>
                </button>
              )}
          </div>

          <h1 className="font-display mt-3 text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl">
            Track your Chaskbox Order
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500 sm:text-sm">
            Enter your Order Code (e.g.{" "}
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs font-bold text-zinc-800">
              ZLM-4821
            </code>
            ) and mobile number to see live updates from the kitchen.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void lookupOrder(code, phone);
            }}
            className="mt-5 grid gap-2.5 sm:grid-cols-12"
          >
            <div className="relative sm:col-span-5">
              <Hash className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Order Code (ZLM-1234)"
                className="w-full rounded-2xl border border-zinc-200/90 bg-zinc-50/80 py-3 pr-3.5 pl-9 font-mono text-sm font-bold text-zinc-900 uppercase outline-none transition focus:border-[#E4002B] focus:bg-white focus:ring-2 focus:ring-[#E4002B]/15"
              />
            </div>

            <div className="relative sm:col-span-4">
              <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="03XX-XXXXXXX"
                className="w-full rounded-2xl border border-zinc-200/90 bg-zinc-50/80 py-3 pr-3.5 pl-9 text-sm font-medium text-zinc-900 outline-none transition focus:border-[#E4002B] focus:bg-white focus:ring-2 focus:ring-[#E4002B]/15"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#E4002B] to-[#FF6A00] px-4 py-3 text-sm font-extrabold text-white shadow-md shadow-[#E4002B]/25 transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60 sm:col-span-3"
            >
              <Search className="h-4 w-4" />
              <span>{loading ? "Checking..." : "Track"}</span>
            </button>
          </form>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
              <XCircle className="h-4 w-4 shrink-0 text-[#E4002B]" />
              <span>{error}</span>
            </div>
          )}

          {/* Empty State Helper Hint */}
          {!order && !error && (
            <div className="mt-6 grid grid-cols-3 gap-2.5 border-t border-zinc-100 pt-5 text-center">
              <div className="rounded-2xl bg-zinc-50/90 p-3">
                <UtensilsCrossed className="mx-auto h-4.5 w-4.5 text-[#E4002B]" />
                <p className="mt-1.5 text-[11px] font-bold text-zinc-800">
                  Live Kitchen
                </p>
                <p className="text-[10px] text-zinc-500">Real-time status</p>
              </div>
              <div className="rounded-2xl bg-zinc-50/90 p-3">
                <Bike className="mx-auto h-4.5 w-4.5 text-emerald-600" />
                <p className="mt-1.5 text-[11px] font-bold text-zinc-800">
                  Auto Refresh
                </p>
                <p className="text-[10px] text-zinc-500">Every 15 seconds</p>
              </div>
              <div className="rounded-2xl bg-zinc-50/90 p-3">
                <PackageCheck className="mx-auto h-4.5 w-4.5 text-amber-600" />
                <p className="mt-1.5 text-[11px] font-bold text-zinc-800">
                  WhatsApp Sync
                </p>
                <p className="text-[10px] text-zinc-500">Instant alerts</p>
              </div>
            </div>
          )}
        </div>

        {/* Tracked Order Result Card */}
        {order && (
          <div className="mt-5 overflow-hidden rounded-[28px] border border-white/85 bg-white/90 shadow-[0_14px_40px_rgba(15,23,42,0.08)] backdrop-blur-xl">
            {/* Vibrant Live Status Banner Header */}
            <div
              className={`px-5 py-5 text-white sm:px-7 ${
                order.status === "cancelled"
                  ? "bg-gradient-to-r from-zinc-800 to-zinc-700"
                  : order.status === "delivered"
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600"
                  : "bg-gradient-to-r from-[#E4002B] via-[#E4002B] to-[#FF6A00]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-xs font-extrabold tracking-wide text-white backdrop-blur-md">
                    {order.orderCode}
                  </span>
                  <h2 className="font-display mt-2 text-xl font-extrabold leading-tight sm:text-2xl">
                    {order.status === "cancelled"
                      ? "Order Cancelled"
                      : activeStepMeta.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-white/90">
                    {order.status === "cancelled"
                      ? order.cancelReason ||
                        "This order was cancelled by the restaurant."
                      : activeStepMeta.subtitle}
                  </p>
                </div>

                {order.status !== "cancelled" &&
                  order.status !== "delivered" && (
                    <div className="rounded-2xl bg-white/15 px-3.5 py-2 text-right backdrop-blur-md">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/80">
                        Est. Time
                      </p>
                      <p className="text-lg font-extrabold leading-tight">
                        ~{order.deliveryTimeMins}m
                      </p>
                    </div>
                  )}
              </div>
            </div>

            <div className="p-5 sm:p-7">
              {/* Restaurant + Grand Total Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-100 bg-zinc-50/80 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-[#E4002B]">
                    <Store className="h-5 w-5" />
                  </span>
                  <div>
                    <Link
                      href={`/restaurants/${order.restaurantSlug}`}
                      className="text-sm font-extrabold text-zinc-900 hover:text-[#E4002B] hover:underline sm:text-base"
                    >
                      {order.restaurantName}
                    </Link>
                    <p className="text-[11px] font-medium text-zinc-500">
                      Placed{" "}
                      {new Date(order.createdAt).toLocaleString("en-PK", {
                        timeZone: "Asia/Karachi",
                        day: "2-digit",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                        hour12: true,
                      })}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-[11px] font-semibold text-zinc-500">
                    Total Payable
                  </p>
                  <p className="text-lg font-extrabold text-zinc-900">
                    Rs. {order.totalPkr.toLocaleString()}
                  </p>
                </div>
              </div>

              {order.scheduledFor && (
                <div className="mt-4 flex items-center gap-2 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-2.5 text-xs font-bold text-purple-800">
                  <CalendarClock className="h-4 w-4 shrink-0" />
                  <span>
                    Scheduled Pre-Order for:{" "}
                    {new Date(order.scheduledFor).toLocaleString("en-PK", {
                      timeZone: "Asia/Karachi",
                      day: "2-digit",
                      month: "short",
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true,
                    })}
                  </span>
                </div>
              )}

              {order.busyMode &&
                order.status !== "delivered" &&
                order.status !== "cancelled" && (
                  <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                    Kitchen is currently busy — estimated time is around{" "}
                    <strong>{order.deliveryTimeMins} mins</strong>.
                  </div>
                )}

              {order.status !== "delivered" && order.status !== "cancelled" && (
                <div className="mt-4">
                  <OrderStatusPushButton
                    orderCode={order.orderCode}
                    customerPhone={phone}
                  />
                </div>
              )}

              {/* Connected 5-Step Animated Progress Tracker */}
              {order.status !== "cancelled" && (
                <div className="relative mt-7 mb-2 px-1">
                  {/* Background & Active Connecting Track Line */}
                  <div className="absolute top-5 right-7 left-7 h-1 rounded-full bg-zinc-200">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        order.status === "delivered"
                          ? "bg-emerald-500"
                          : "bg-gradient-to-r from-[#E4002B] to-rose-400"
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  <div className="relative grid grid-cols-5 gap-1">
                    {STEPS.map((step, index) => {
                      const Icon = step.icon;
                      const isCompleted = index < currentStepIndex;
                      const isCurrent = index === currentStepIndex;
                      const isReached = index <= currentStepIndex;
                      return (
                        <div key={step.key} className="flex flex-col items-center text-center">
                          <div
                            className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all duration-300 ${
                              isCurrent
                                ? order.status === "delivered"
                                  ? "border-emerald-500 bg-emerald-500 text-white shadow-md shadow-emerald-500/30 ring-4 ring-emerald-500/20"
                                  : "border-[#E4002B] bg-[#E4002B] text-white shadow-md shadow-rose-500/30 ring-4 ring-rose-500/20"
                                : isCompleted
                                ? "border-[#E4002B] bg-[#E4002B] text-white"
                                : "border-zinc-200 bg-white text-zinc-400"
                            }`}
                          >
                            {isCompleted ? (
                              <Check className="h-4.5 w-4.5" strokeWidth={2.8} />
                            ) : (
                              <Icon className="h-4 w-4" strokeWidth={2.3} />
                            )}
                          </div>
                          <p
                            className={`mt-2 text-[10.5px] font-extrabold leading-tight sm:text-xs ${
                              isReached ? "text-zinc-900" : "text-zinc-400"
                            }`}
                          >
                            {step.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Itemized Receipt Summary */}
              <div className="mt-6 overflow-hidden rounded-2xl border border-zinc-200/80 bg-zinc-50/70">
                <div className="flex items-center justify-between border-b border-zinc-200/70 bg-white/80 px-4 py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-zinc-800">
                    <Receipt className="h-3.5 w-3.5 text-[#E4002B]" />
                    Order Summary
                  </span>
                  <span className="text-[11px] font-bold text-zinc-500">
                    {order.items.reduce((s, i) => s + i.quantity, 0)} items
                  </span>
                </div>

                <ul className="divide-y divide-zinc-200/60 px-4 py-1 text-xs text-zinc-700">
                  {order.items.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <span className="font-medium text-zinc-800">
                        <strong className="mr-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-rose-50 px-1 text-[11px] font-extrabold text-[#E4002B]">
                          {item.quantity}x
                        </strong>
                        {item.itemName}
                      </span>
                      <span className="shrink-0 font-bold text-zinc-900">
                        Rs. {(item.unitPricePkr * item.quantity).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="space-y-1 border-t border-zinc-200/80 bg-white/80 px-4 py-3 text-xs">
                  <div className="flex justify-between text-zinc-500">
                    <span>Items Subtotal</span>
                    <span className="font-semibold text-zinc-700">
                      Rs. {itemsSubtotal.toLocaleString()}
                    </span>
                  </div>
                  {typeof order.deliveryFeePkr === "number" && (
                    <div className="flex justify-between text-zinc-500">
                      <span>Delivery Fee</span>
                      <span
                        className={`font-semibold ${
                          order.deliveryFeePkr === 0
                            ? "text-emerald-700"
                            : "text-zinc-700"
                        }`}
                      >
                        {order.deliveryFeePkr === 0
                          ? "FREE"
                          : `Rs. ${order.deliveryFeePkr.toLocaleString()}`}
                      </span>
                    </div>
                  )}
                  {typeof order.packagingFeePkr === "number" &&
                    order.packagingFeePkr > 0 && (
                      <div className="flex justify-between text-zinc-500">
                        <span>Packaging Fee</span>
                        <span className="font-semibold text-zinc-700">
                          Rs. {order.packagingFeePkr.toLocaleString()}
                        </span>
                      </div>
                    )}
                  <div className="flex justify-between border-t border-zinc-100 pt-2 text-sm font-extrabold text-zinc-900">
                    <span>Total</span>
                    <span className="text-[#E4002B]">
                      Rs. {order.totalPkr.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-zinc-500">
                  {order.status !== "delivered" && order.status !== "cancelled"
                    ? "Auto-updating live every 15 seconds..."
                    : "Thank you for choosing Chaskbox!"}
                </p>
                <Link
                  href={`/restaurants/${order.restaurantSlug}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-4 py-2 text-xs font-extrabold text-white transition hover:bg-zinc-800"
                >
                  <span>Visit {order.restaurantName}</span>
                </Link>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <TrackOrderContent />
    </Suspense>
  );
}
