"use client";

import Image from "next/image";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, Gift, Share2, Sparkles, Tag, User } from "lucide-react";
import { CircleLoader } from "@/components/CircleLoader";
import { CustomerReferralPanel } from "@/components/CustomerExtrasModal";

function ReferralContent() {
  const [loading, setLoading] = useState(true);
  const [loggedIn, setLoggedIn] = useState(false);
  const [referralEnabled, setReferralEnabled] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/settings", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
      fetch("/api/customer/me", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
    ])
      .then(
        ([settingsData, meData]: [
          { referralEnabled?: boolean } | null,
          { customer?: { customerId: string } | null } | null,
        ]) => {
          if (!active) return;
          if (typeof settingsData?.referralEnabled === "boolean") {
            setReferralEnabled(settingsData.referralEnabled);
          }
          setLoggedIn(Boolean(meData?.customer));
        }
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="sticky top-0 z-20 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center">
            <Image
              src="/chaskbox-logo.png"
              alt="Chaskbox"
              width={150}
              height={46}
              priority
              className="h-9 w-auto object-contain sm:h-11"
            />
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50"
            >
              <User className="h-3.5 w-3.5 text-[#E4002B]" />
              <span>Profile</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Home</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:py-10">
        {loading ? (
          <div className="py-12">
            <CircleLoader />
          </div>
        ) : !referralEnabled ? (
          <section className="rounded-3xl border border-zinc-200 bg-white p-8 text-center shadow-2xs">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-500">
              <Gift className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold text-zinc-900">
              Referral Program is Currently Paused
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
              The Chaskbox Refer &amp; Earn program is currently turned off by
              Admin. Check back soon or explore restaurants in your area!
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#E4002B] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024]"
            >
              Explore Restaurants →
            </Link>
          </section>
        ) : (
          <>
            {/* Referral Hero */}
            <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#E4002B] via-[#C20024] to-amber-600 p-6 text-white shadow-lg sm:p-8">
              <div className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
              <div className="relative z-10">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider backdrop-blur-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  Chaskbox Refer &amp; Earn
                </span>
                <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Invite a Friend, Get Rs. 150 OFF Each!
                </h1>
                <p className="mt-2 max-w-xl text-xs leading-relaxed text-white/90 sm:text-sm">
                  Share your Chaskbox referral code with friends &amp; family in
                  Sohawa, Gujar Khan &amp; Dhok Amb. When they enter your code
                  during Sign Up, they get Rs. 150 OFF — and after their first
                  order, you unlock a Rs. 150 coupon too!
                </p>
              </div>
            </section>

            {/* Main Interactive Referral Card */}
            {!loggedIn ? (
              <section className="rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-2xs sm:p-8">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-[#E4002B]">
                  <Gift className="h-7 w-7" />
                </div>
                <h2 className="mt-4 text-lg font-extrabold text-zinc-900">
                  Log in to get your Personal Referral Code
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                  Sign in with WhatsApp or Email on Chaskbox to generate your
                  shareable code and track your Rs. 150 reward coupons.
                </p>
                <Link
                  href="/"
                  className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#E4002B] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024]"
                >
                  Log In / Sign Up on Chaskbox →
                </Link>
              </section>
            ) : (
              <CustomerReferralPanel />
            )}

            {/* How It Works — 3 Simple Steps */}
            <section className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-[#E4002B]">
                  <Share2 className="h-4 w-4" />
                </span>
                <h3 className="mt-3 text-sm font-extrabold text-zinc-900">
                  1. Share Your Code
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                  Copy your <code className="font-mono font-bold">KF-XXXXXX</code>{" "}
                  code or tap WhatsApp to send it directly to friends.
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <Tag className="h-4 w-4" />
                </span>
                <h3 className="mt-3 text-sm font-extrabold text-zinc-900">
                  2. Friend Enters at Sign Up
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                  Your friend enters your referral code while creating their
                  account &amp; setting their password to unlock Rs. 150 OFF
                  (orders Rs. 500+).
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Gift className="h-4 w-4" />
                </span>
                <h3 className="mt-3 text-sm font-extrabold text-zinc-900">
                  3. You Earn Rs. 150 Too!
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                  When your friend places their first order, Chaskbox
                  automatically sends you a Rs. 150 coupon here &amp; on
                  WhatsApp!
                </p>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default function ReferralPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <ReferralContent />
    </Suspense>
  );
}
