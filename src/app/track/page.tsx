"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  Clock,
  Heart,
  PackageCheck,
  Search,
  UtensilsCrossed,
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
  { key: "pending", label: "Order Placed", icon: Clock },
  { key: "accepted", label: "Accepted", icon: CheckCircle2 },
  { key: "preparing", label: "Preparing", icon: UtensilsCrossed },
  { key: "out_for_delivery", label: "Out for Delivery", icon: Bike },
  { key: "delivered", label: "Delivered", icon: PackageCheck },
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
            new Notification(`Khaofox Order ${data.order!.orderCode}`, {
              body: `${data.order!.restaurantName}: Status is now ${data.order!.status.replace(/_/g, " ").toUpperCase()}`,
              icon: "/icons/khaofox-app-192.png",
            });
          } catch {
            // Ignore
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
            new Notification(`Khaofox Order ${data.order!.orderCode}`, {
              body: `${data.order!.restaurantName}: Status is now ${data.order!.status.replace(/_/g, " ").toUpperCase()}`,
              icon: "/icons/khaofox-app-192.png",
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

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2">
            <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-[#E11D48] text-white">
              <Bike className="h-5 w-5" strokeWidth={2.2} />
              <Heart
                className="absolute -top-1 -right-1 h-3.5 w-3.5 fill-white text-[#E11D48]"
                strokeWidth={2.5}
              />
            </span>
            <span className="text-[22px] font-bold tracking-tight text-[#E11D48]">
              khaofox
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-10">
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8">
          <span className="inline-block rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-[#B45309] ring-1 ring-amber-200">
            Live Order Tracking
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-zinc-900">
            Track your Khaofox Order
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Enter your Order Code (e.g. <code className="font-mono">ZLM-4821</code>)
            and mobile number to see live kitchen updates.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void lookupOrder(code, phone);
            }}
            className="mt-6 grid gap-3 sm:grid-cols-12"
          >
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Order Code (ZLM-1234)"
              className="rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm font-mono uppercase outline-none focus:border-[#E11D48] sm:col-span-5"
            />
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Mobile Number"
              className="rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#E11D48] sm:col-span-4"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E11D48] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#BE123C] disabled:opacity-50 sm:col-span-3"
            >
              <Search className="h-4 w-4" />
              <span>{loading ? "..." : "Track"}</span>
            </button>
          </form>

          {error && (
            <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}

          {order && (
            <div className="mt-8 border-t border-zinc-100 pt-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-extrabold text-[#E11D48]">
                    {order.orderCode}
                  </p>
                  <Link
                    href={`/restaurants/${order.restaurantSlug}`}
                    className="text-lg font-extrabold text-zinc-900 hover:underline"
                  >
                    {order.restaurantName}
                  </Link>
                </div>
                <div className="text-right">
                  <p className="text-xs text-zinc-500">Cash on Delivery</p>
                  <p className="text-lg font-extrabold text-zinc-900">
                    Rs. {order.totalPkr.toLocaleString()}
                  </p>
                </div>
              </div>

              {order.scheduledFor && (
                <div className="mt-4 rounded-xl border border-purple-200 bg-purple-50 px-3.5 py-2 text-xs font-bold text-purple-800">
                  Scheduled Pre-Order for:{" "}
                  {new Date(order.scheduledFor).toLocaleString("en-PK", {
                    timeZone: "Asia/Karachi",
                    day: "2-digit",
                    month: "short",
                    hour: "numeric",
                    minute: "2-digit",
                    hour12: true,
                  })}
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

              {order.status === "cancelled" ? (
                <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                  <p className="font-bold">
                    This order was cancelled by the restaurant.
                  </p>
                  {order.cancelReason && (
                    <p className="mt-1 text-xs font-semibold text-rose-800">
                      Reason: {order.cancelReason}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  {order.busyMode && order.status !== "delivered" && (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800">
                      Kitchen is currently busy — estimated delivery time is around{" "}
                      <strong>{order.deliveryTimeMins} mins</strong>.
                    </div>
                  )}
                  <div className="mt-6 grid grid-cols-5 gap-2">
                    {STEPS.map((step, index) => {
                      const Icon = step.icon;
                      const done = index <= currentStepIndex;
                      return (
                        <div key={step.key} className="text-center">
                          <div
                            className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full border-2 transition ${
                              done
                                ? "border-[#E11D48] bg-[#E11D48] text-white"
                                : "border-zinc-200 bg-zinc-50 text-zinc-400"
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <p
                            className={`mt-2 text-[11px] font-bold ${
                              done ? "text-zinc-900" : "text-zinc-400"
                            }`}
                          >
                            {step.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              <ul className="mt-6 divide-y divide-zinc-100 rounded-2xl border border-zinc-100 bg-zinc-50/70 px-4 py-2 text-xs text-zinc-700">
                {order.items.map((item, idx) => (
                  <li key={idx} className="flex justify-between py-2">
                    <span>
                      <strong>{item.quantity}x</strong> {item.itemName}
                    </span>
                    <span className="font-semibold">
                      Rs. {(item.unitPricePkr * item.quantity).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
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
