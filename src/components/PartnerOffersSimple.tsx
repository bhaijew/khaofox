"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, BadgePercent, CheckCircle2, Flame, Sparkles } from "lucide-react";

interface PartnerOffersSimpleProps {
  restaurantName: string;
  initialDiscountPercent: number;
  initialDiscountMinPkr: number;
  initialDealEnabled: boolean;
  initialDealTitle: string;
  initialDealExpiresAt: string | null;
}

export function PartnerOffersSimple({
  restaurantName,
  initialDiscountPercent,
  initialDiscountMinPkr,
  initialDealEnabled,
  initialDealTitle,
  initialDealExpiresAt,
}: PartnerOffersSimpleProps) {
  const [discountPct, setDiscountPct] = useState(initialDiscountPercent);
  const [minOrderPkr, setMinOrderPkr] = useState(initialDiscountMinPkr || 1000);
  const [savingDiscount, setSavingDiscount] = useState(false);
  const [discountMsg, setDiscountMsg] = useState<string | null>(null);

  const [dealEnabled, setDealEnabled] = useState(initialDealEnabled);
  const [dealTitle, setDealTitle] = useState(
    initialDealTitle || "Dine-In Only: All Large Pizzas Rs. 1,000"
  );
  const [dealDays, setDealDays] = useState<1 | 3 | 7>(3);
  const [dealExpiresAt, setDealExpiresAt] = useState<string | null>(
    initialDealExpiresAt
  );
  const [savingDeal, setSavingDeal] = useState(false);
  const [dealMsg, setDealMsg] = useState<string | null>(null);

  async function saveDiscount() {
    setSavingDiscount(true);
    setDiscountMsg(null);
    try {
      const res = await fetch("/api/partner/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          autoDiscountPercent: discountPct,
          autoDiscountMinPkr: minOrderPkr,
        }),
      });
      if (res.ok) {
        setDiscountMsg(
          discountPct > 0
            ? `Saved! Ab Rs. ${minOrderPkr.toLocaleString()}+ ke orders par ${discountPct}% OFF active hai.`
            : "Saved! Order discount band kar diya gaya hai."
        );
      } else {
        setDiscountMsg("Error: Save nahi ho saka, dubara try karein.");
      }
    } catch {
      setDiscountMsg("Network error. Internet check karein.");
    } finally {
      setSavingDiscount(false);
    }
  }

  async function saveSpecialDeal(nextEnabled = dealEnabled) {
    setSavingDeal(true);
    setDealMsg(null);
    try {
      const res = await fetch("/api/partner/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dineInDealEnabled: nextEnabled,
          dineInDealTitle: dealTitle,
          dineInDealDays: nextEnabled ? dealDays : 0,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        offers?: { dineInDealExpiresAt?: string | null };
      };
      if (res.ok && data.ok) {
        setDealEnabled(nextEnabled);
        setDealExpiresAt(data.offers?.dineInDealExpiresAt ?? null);
        setDealMsg(
          nextEnabled
            ? `Saved! "${dealTitle}" ${dealDays} din ke liye live ho gayi hai.`
            : "Saved! Special deal banner band kar diya gaya hai."
        );
      } else {
        setDealMsg("Error: Save nahi ho saka, dubara try karein.");
      }
    } catch {
      setDealMsg("Network error. Internet check karein.");
    } finally {
      setSavingDeal(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FFF5EE] px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Top Simple Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-5 py-4 shadow-xs">
          <div>
            <Link
              href="/partner"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E4002B] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Partner Dashboard</span>
            </Link>
            <h1 className="mt-1 text-xl font-extrabold text-zinc-900">
              {restaurantName} — Easy Discounts &amp; Offers
            </h1>
            <p className="text-xs text-zinc-500">
              Sirf 2 aasan steps mein apni shop ke liye discount aur special deal lagayein.
            </p>
          </div>
          <Link
            href="/partner/deals"
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-bold text-zinc-800 hover:bg-zinc-100"
          >
            Combo Deals Banayein →
          </Link>
        </div>

        {/* CARD 1: SIMPLE ORDER DISCOUNT */}
        <section className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <BadgePercent className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-zinc-900">
                1. Order par % Discount Lagayein
              </h2>
              <p className="text-xs text-zinc-500">
                Select karein kitna discount dena hai aur kitne Rs. ke order par.
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <p className="text-xs font-bold text-zinc-700">
                Kitna Discount Dena Hai?
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {[0, 5, 10, 15, 20].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setDiscountPct(pct)}
                    className={`rounded-2xl py-3 text-xs font-extrabold transition ${
                      discountPct === pct
                        ? pct === 0
                          ? "bg-zinc-900 text-white shadow-sm"
                          : "bg-emerald-600 text-white shadow-sm"
                        : "border border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100"
                    }`}
                  >
                    {pct === 0 ? "Band (0%)" : `${pct}% OFF`}
                  </button>
                ))}
              </div>
            </div>

            {discountPct > 0 && (
              <div>
                <p className="text-xs font-bold text-zinc-700">
                  Kam az kam kitne Rs. ke order par?
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[0, 500, 1000, 1500].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setMinOrderPkr(amt)}
                      className={`rounded-xl py-2.5 text-xs font-bold transition ${
                        minOrderPkr === amt
                          ? "bg-zinc-900 text-white"
                          : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                      }`}
                    >
                      {amt === 0 ? "Har Order Par" : `Rs. ${amt.toLocaleString()}+`}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={0}
                  max={20000}
                  value={minOrderPkr}
                  onChange={(e) => setMinOrderPkr(Number(e.target.value) || 0)}
                  placeholder="Ya khud Rs. likhein (e.g. 1000)"
                  className="mt-2.5 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-emerald-600"
                />
              </div>
            )}

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-bold text-emerald-900">
              {discountPct > 0
                ? `Preview: Customer ko Rs. ${minOrderPkr.toLocaleString()}+ ke order par automatically ${discountPct}% OFF milega.`
                : "Abhi order discount band hai."}
            </div>

            {discountMsg && (
              <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{discountMsg}</span>
              </p>
            )}

            <button
              type="button"
              disabled={savingDiscount}
              onClick={() => void saveDiscount()}
              className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {savingDiscount ? "Saving..." : "Discount Save Karein"}
            </button>
          </div>
        </section>

        {/* CARD 2: SPECIAL TIMED DEAL BANNER */}
        <section className="rounded-3xl border border-amber-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <Flame className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-zinc-900">
                  2. Special Deal Banner (1 / 3 / 7 Din)
                </h2>
                <p className="text-xs text-zinc-500">
                  Dine-In ya Flash deal lagayein — selected dino ke baad khud band ho jayegi.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={dealEnabled}
              onClick={() => setDealEnabled((p) => !p)}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                dealEnabled ? "bg-[#E4002B]" : "bg-zinc-300"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                  dealEnabled ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <p className="text-xs font-bold text-zinc-700">
                Deal Kya Hai? (Quick Examples ya Khud Likhein)
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[
                  "Dine-In Only: All Large Pizzas Rs. 1,000",
                  "Today Special: Buy 1 Zinger Get 1 Free",
                  "Weekend Offer: 15% OFF on Family Deals",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setDealTitle(preset);
                      setDealEnabled(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{preset}</span>
                  </button>
                ))}
              </div>
              <input
                type="text"
                maxLength={140}
                value={dealTitle}
                onChange={(e) => setDealTitle(e.target.value)}
                placeholder="Apni deal likhein..."
                className="mt-2.5 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-[#E4002B]"
              />
            </div>

            <div>
              <p className="text-xs font-bold text-zinc-700">
                Kitne Din Chalani Hai?
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {([1, 3, 7] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setDealDays(d);
                      setDealEnabled(true);
                    }}
                    className={`rounded-2xl py-2.5 text-xs font-extrabold transition ${
                      dealEnabled && dealDays === d
                        ? "bg-[#E4002B] text-white shadow-sm"
                        : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                    }`}
                  >
                    {d} {d === 1 ? "Din" : "Din"}
                  </button>
                ))}
              </div>
            </div>

            {dealEnabled && dealExpiresAt && (
              <p className="text-xs font-semibold text-amber-800">
                Ye deal auto-band hogi:{" "}
                <strong>
                  {new Date(dealExpiresAt).toLocaleString("en-PK", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Karachi",
                  })}
                </strong>
              </p>
            )}

            {dealMsg && (
              <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{dealMsg}</span>
              </p>
            )}

            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={savingDeal}
                onClick={() => void saveSpecialDeal(true)}
                className="w-full rounded-2xl bg-[#E4002B] py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#c80025] disabled:opacity-60"
              >
                {savingDeal ? "Saving..." : "Deal ON Karein"}
              </button>
              <button
                type="button"
                disabled={savingDeal}
                onClick={() => void saveSpecialDeal(false)}
                className="w-full rounded-2xl border border-zinc-200 bg-zinc-100 py-3 text-sm font-extrabold text-zinc-800 transition hover:bg-zinc-200 disabled:opacity-60"
              >
                Deal Band Karein
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
