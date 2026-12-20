"use client";

import { useEffect, useState } from "react";
import { BarChart3, Flame, RefreshCw, TrendingUp } from "lucide-react";
import type { PartnerAnalyticsData } from "@/app/api/partner/analytics/route";

export function PartnerSalesAnalyticsCard() {
  const [range, setRange] = useState<"today" | "week" | "month">("today");
  const [data, setData] = useState<PartnerAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/partner/analytics?range=${range}`, {
          cache: "no-store",
        });
        const json = res.ok
          ? ((await res.json()) as { analytics?: PartnerAnalyticsData })
          : null;
        if (active && json?.analytics) {
          setData(json.analytics);
        }
      } catch {
        // Ignore transient errors
      } finally {
        if (active) setLoading(false);
      }
    };
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(id);
    };
  }, [range, open]);

  const maxQty = Math.max(1, ...(data?.topDishes.map((d) => d.totalQty) ?? [1]));

  return (
    <div className="mb-4 rounded-[5px] border border-zinc-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen((p) => !p)}
          className="flex items-center gap-2 text-left"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-[5px] bg-emerald-50 text-emerald-700">
            <BarChart3 className="h-4 w-4" />
          </span>
          <span>
            <span className="block text-xs font-extrabold text-zinc-900">
              Sales Analytics &amp; Top 5 Best-Selling Dishes
            </span>
            <span className="block text-[11px] text-zinc-500">
              View Today, 7-Day &amp; 30-Day sales, delivered/cancelled stats &amp; top items
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => setOpen((p) => !p)}
          className="w-full rounded-[5px] border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 sm:w-auto"
        >
          {open ? "Hide Analytics" : "View Analytics"}
        </button>
      </div>

      {open && (
        <div className="border-t border-zinc-100 px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-[5px] border border-zinc-200 bg-zinc-50 p-0.5">
              {(
                [
                  { id: "today", label: "Today (24h)" },
                  { id: "week", label: "7 Days" },
                  { id: "month", label: "30 Days" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRange(tab.id)}
                  className={`rounded px-3 py-1 text-xs font-bold transition ${
                    range === tab.id
                      ? "bg-[#E11D48] text-white"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {loading && (
              <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Loading...
              </span>
            )}
          </div>

          {data && (
            <>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-[5px] border border-emerald-200 bg-emerald-50/70 p-3">
                  <p className="text-[11px] font-bold text-emerald-700">
                    Total Sales
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-emerald-950">
                    Rs. {data.totalSalesPkr.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-[5px] border border-zinc-200 bg-zinc-50/70 p-3">
                  <p className="text-[11px] font-bold text-zinc-500">
                    Delivered / Total
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-zinc-900">
                    {data.deliveredCount} / {data.totalOrders}
                  </p>
                </div>
                <div className="rounded-[5px] border border-rose-200 bg-rose-50/60 p-3">
                  <p className="text-[11px] font-bold text-rose-700">
                    Cancelled
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-rose-900">
                    {data.cancelledCount}
                  </p>
                </div>
                <div className="rounded-[5px] border border-amber-200 bg-amber-50/70 p-3">
                  <p className="text-[11px] font-bold text-amber-800">
                    Avg Order Value
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-amber-950">
                    Rs. {data.avgOrderValuePkr.toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-800">
                  <TrendingUp className="h-3.5 w-3.5 text-[#E11D48]" />
                  <span>Top 5 Best-Selling Dishes</span>
                </p>
                {data.topDishes.length === 0 ? (
                  <p className="mt-2 rounded-[5px] bg-zinc-50 p-3 text-xs text-zinc-500">
                    No completed orders in this period yet.
                  </p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {data.topDishes.map((dish, idx) => {
                      const pct = Math.max(8, Math.round((dish.totalQty / maxQty) * 100));
                      return (
                        <div key={`${dish.itemName}-${idx}`} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-1.5 font-bold text-zinc-800">
                              <Flame className="h-3.5 w-3.5 text-[#E11D48]" />
                              <span>{dish.itemName}</span>
                            </span>
                            <span className="font-semibold text-zinc-600">
                              {dish.totalQty} sold • Rs.{" "}
                              {dish.totalRevenuePkr.toLocaleString()}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#E11D48] to-amber-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
