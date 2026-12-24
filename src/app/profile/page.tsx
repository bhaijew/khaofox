"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Gift,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  MessageSquareReply,
  Phone,
  Send,
  ShoppingBag,
  Star,
  User,
} from "lucide-react";
import type {
  CustomerPastOrder,
  CustomerReviewItem,
} from "@/app/api/customer/me/route";
import { CircleLoader } from "@/components/CircleLoader";
import { CustomerAddressesPanel } from "@/components/CustomerExtrasModal";

interface CustomerProfileUser {
  customerId: string;
  name: string;
  phone: string;
  email: string;
  defaultAddress: string | null;
  hasCustomPassword?: boolean;
}

export default function CustomerProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<CustomerProfileUser | null>(null);
  const [orders, setOrders] = useState<CustomerPastOrder[]>([]);
  const [reviews, setReviews] = useState<CustomerReviewItem[]>([]);
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [savingReplyId, setSavingReplyId] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [setupReferralCode, setSetupReferralCode] = useState("");
  const [referralEnabled, setReferralEnabled] = useState(true);
  const [showChangePw, setShowChangePw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwNotice, setPwNotice] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { referralEnabled?: boolean } | null) => {
        if (active && typeof d?.referralEnabled === "boolean") {
          setReferralEnabled(d.referralEnabled);
        }
      })
      .catch(() => {});

    fetch("/api/customer/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            customer?: CustomerProfileUser | null;
            orders?: CustomerPastOrder[];
            reviews?: CustomerReviewItem[];
          } | null
        ) => {
          if (!active) return;
          setUser(data?.customer ?? null);
          setOrders(data?.orders ?? []);
          setReviews(data?.reviews ?? []);
        }
      )
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCustomerReply(reviewId: string) {
    const trimmed = replyDraft.trim();
    if (!trimmed) return;
    setSavingReplyId(reviewId);
    setReplyError(null);
    const prevReviews = reviews;
    // Instant optimistic UI update
    setReviews((prev) =>
      prev.map((rv) =>
        rv.id === reviewId
          ? {
              ...rv,
              customerReply: trimmed,
              customerRepliedAt: new Date().toISOString(),
            }
          : rv
      )
    );
    setReplyingReviewId(null);
    setReplyDraft("");
    try {
      const res = await fetch("/api/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, customerReply: trimmed }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setReviews(prevReviews);
        setReplyError(data.error ?? "Could not save your reply.");
      }
    } catch {
      setReviews(prevReviews);
      setReplyError("Network error while sending reply.");
    } finally {
      setSavingReplyId(null);
    }
  }

  async function handleSavePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwNotice(null);
    if (newPassword.length < 6) {
      setPwError("Password must be at least 6 characters.");
      return;
    }
    setSavingPassword(true);
    try {
      const res = await fetch("/api/customer/set-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password: newPassword,
          referralCode:
            referralEnabled && user?.hasCustomPassword === false
              ? setupReferralCode.trim()
              : "",
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        welcomeCoupon?: string | null;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setPwError(data.error ?? "Could not save password.");
        return;
      }
      setUser((prev) => (prev ? { ...prev, hasCustomPassword: true } : prev));
      setNewPassword("");
      setSetupReferralCode("");
      setShowChangePw(false);
      setPwNotice(
        data.welcomeCoupon
          ? `Password saved & Referral applied! Use promo code ${data.welcomeCoupon} at checkout for Rs. 150 OFF!`
          : "Password saved! Next time log in directly with your WhatsApp number or email + password (no OTP needed)."
      );
    } catch {
      setPwError("Network error while saving password.");
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/customer/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-x-clip bg-gradient-to-br from-rose-50/90 via-[#FFF5EE] to-amber-50/70 text-zinc-900">
      {/* Subtle Ambient Glass Background Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-24 -right-24 h-72 w-72 rounded-full bg-rose-300/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 -left-20 h-72 w-72 rounded-full bg-amber-300/20 blur-3xl"
      />

      <header className="sticky top-0 z-20 border-b border-white/70 bg-white/75 shadow-2xs backdrop-blur-xl">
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
            {referralEnabled && (
              <Link
                href="/referral"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 ring-1 ring-amber-200 transition hover:bg-amber-100"
              >
                <Gift className="h-3.5 w-3.5 text-[#E4002B]" />
                <span>Refer &amp; Earn</span>
              </Link>
            )}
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

      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-8">
        {loading ? (
          <div className="py-16">
            <CircleLoader />
          </div>
        ) : !user ? (
          <div className="mx-auto max-w-md rounded-3xl border border-white/80 bg-white/75 p-8 text-center shadow-[0_8px_32px_rgba(225,29,72,0.08)] backdrop-blur-xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-[#E4002B]">
              <User className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold text-zinc-900">
              Sign in to view your Profile
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
              Log in with WhatsApp or Email on Chaskbox to manage your saved
              delivery addresses, view past orders, and earn Rs. 150 referral rewards.
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-[#E4002B] py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024]"
            >
              Go to Chaskbox Home &amp; Log In
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Profile Hero + Logout (Frosted Glass Card) */}
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/80 bg-white/75 p-5 shadow-[0_8px_30px_rgba(225,29,72,0.07)] backdrop-blur-xl sm:p-6">
              <div className="flex items-center gap-3.5">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E4002B] to-[#C20024] text-xl font-extrabold text-white shadow-sm">
                  {user.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-xl font-extrabold text-zinc-900">
                    {user.name}
                  </h1>
                  <p className="text-xs font-medium text-zinc-500">
                    Chaskbox Member • {orders.length}{" "}
                    {orders.length === 1 ? "order" : "orders"} placed
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={loggingOut}
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-[#E4002B] transition hover:bg-rose-100 disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{loggingOut ? "Logging out..." : "Logout"}</span>
              </button>
            </section>

            {/* Quick Refer & Earn Banner */}
            {referralEnabled && (
              <Link
                href="/referral"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#E4002B] via-[#C20024] to-amber-600 p-4 text-white shadow-sm transition hover:opacity-95 sm:px-6"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20">
                    <Gift className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold">
                      Invite Friends &amp; Get Rs. 150 OFF Each!
                    </p>
                    <p className="text-xs text-white/90">
                      Open your Referral page to share your code on WhatsApp &amp; claim rewards.
                    </p>
                  </div>
                </div>
                <span className="rounded-xl bg-white px-3.5 py-1.5 text-xs font-extrabold text-zinc-900">
                  Open Referral Page →
                </span>
              </Link>
            )}

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left Column: Account Details & Saved Addresses */}
              <div className="space-y-6 lg:col-span-5">
                {/* One-Time Password Setup Banner for WhatsApp / Google users */}
                {user.hasCustomPassword === false && (
                  <section className="rounded-3xl border border-amber-200 bg-amber-50/80 p-5 shadow-2xs">
                    <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-amber-950">
                      <KeyRound className="h-4 w-4 text-[#E4002B]" />
                      <span>Set Your Login Password (1-Time)</span>
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-amber-900/90">
                      Set a password once so next time you can log in directly
                      using your WhatsApp number ({user.phone}) + password — no
                      OTP required!
                    </p>
                    <form
                      onSubmit={handleSavePassword}
                      className="mt-3 space-y-2.5"
                    >
                      <input
                        type="password"
                        required
                        minLength={6}
                        maxLength={200}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Create password (min 6 characters)"
                        className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#E4002B]"
                      />
                      {referralEnabled && (
                        <input
                          type="text"
                          maxLength={20}
                          value={setupReferralCode}
                          onChange={(e) =>
                            setSetupReferralCode(e.target.value.toUpperCase())
                          }
                          placeholder="Friend's Referral Code (Optional — e.g. KF-A1B2C3)"
                          className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 font-mono text-xs uppercase outline-none focus:border-[#E4002B]"
                        />
                      )}
                      {pwError && (
                        <p className="text-xs font-semibold text-rose-700">
                          {pwError}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={savingPassword || newPassword.length < 6}
                        className="w-full rounded-xl bg-[#E4002B] py-2 text-xs font-bold text-white hover:bg-[#C20024] disabled:opacity-50"
                      >
                        {savingPassword ? "Saving..." : "Save Login Password"}
                      </button>
                    </form>
                  </section>
                )}

                {pwNotice && (
                  <p className="flex items-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{pwNotice}</span>
                  </p>
                )}

                <section className="rounded-3xl border border-white/80 bg-white/75 p-5 shadow-[0_8px_28px_rgba(0,0,0,0.05)] backdrop-blur-xl">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-zinc-900">
                      Account Details
                    </h2>
                    {user.hasCustomPassword !== false && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowChangePw((prev) => !prev);
                          setPwError(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-bold text-zinc-700 hover:bg-zinc-50"
                      >
                        <KeyRound className="h-3 w-3 text-[#E4002B]" />
                        <span>{showChangePw ? "Close" : "Change Password"}</span>
                      </button>
                    )}
                  </div>
                  {showChangePw && (
                    <form
                      onSubmit={handleSavePassword}
                      className="mt-3 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3"
                    >
                      <input
                        type="password"
                        required
                        minLength={6}
                        maxLength={200}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="New password (min 6 characters)"
                        className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#E4002B]"
                      />
                      {pwError && (
                        <p className="text-[11px] font-semibold text-rose-700">
                          {pwError}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={savingPassword || newPassword.length < 6}
                        className="w-full rounded-lg bg-[#E4002B] py-1.5 text-xs font-bold text-white hover:bg-[#C20024] disabled:opacity-50"
                      >
                        {savingPassword ? "Updating..." : "Update Password"}
                      </button>
                    </form>
                  )}
                  <div className="mt-3 space-y-2.5 text-xs">
                    <div className="rounded-xl bg-zinc-50 p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
                        <User className="h-3.5 w-3.5 text-[#E4002B]" />
                        <span>Full Name</span>
                      </p>
                      <p className="mt-0.5 font-bold text-zinc-900">
                        {user.name}
                      </p>
                    </div>
                    <div className="rounded-xl bg-zinc-50 p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
                        <Phone className="h-3.5 w-3.5 text-[#E4002B]" />
                        <span>Mobile / WhatsApp</span>
                      </p>
                      <p className="mt-0.5 font-bold text-zinc-900">
                        {user.phone}
                      </p>
                    </div>
                    <div className="rounded-xl bg-zinc-50 p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
                        <Mail className="h-3.5 w-3.5 text-[#E4002B]" />
                        <span>Email</span>
                      </p>
                      <p className="mt-0.5 break-all font-bold text-zinc-900">
                        {user.email.replace(
                          /@whatsapp\.zeelema\.pk$/i,
                          "@whatsapp.khaofox.pk"
                        )}
                      </p>
                    </div>
                    {user.defaultAddress && (
                      <div className="rounded-xl bg-zinc-50 p-3">
                        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
                          <MapPin className="h-3.5 w-3.5 text-[#E4002B]" />
                          <span>Default Address</span>
                        </p>
                        <p className="mt-0.5 font-bold text-zinc-900">
                          {user.defaultAddress}
                        </p>
                      </div>
                    )}
                  </div>
                </section>

                <section className="rounded-3xl border border-white/80 bg-white/75 p-5 shadow-[0_8px_28px_rgba(0,0,0,0.05)] backdrop-blur-xl">
                  <CustomerAddressesPanel />
                </section>
              </div>

              {/* Right Column: Order History + My Reviews & Restaurant Replies */}
              <div className="space-y-6 lg:col-span-7">
              <section
                id="orders"
                className="rounded-3xl border border-white/80 bg-white/75 p-5 shadow-[0_8px_28px_rgba(0,0,0,0.05)] backdrop-blur-xl"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-base font-extrabold text-zinc-900">
                    <ShoppingBag className="h-4 w-4 text-[#E4002B]" />
                    <span>My Order History</span>
                  </h2>
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-[#E4002B]">
                    {orders.length}
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  {orders.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/70 p-8 text-center">
                      <p className="text-xs font-semibold text-zinc-600">
                        You haven&apos;t placed any orders yet.
                      </p>
                      <Link
                        href="/"
                        className="mt-3 inline-flex rounded-xl bg-[#E4002B] px-4 py-2 text-xs font-bold text-white hover:bg-[#C20024]"
                      >
                        Explore Kitchens →
                      </Link>
                    </div>
                  ) : (
                    orders.map((order) => {
                      const reorderItems = order.items
                        .filter((i) => i.menuItemId)
                        .map((i) => ({ id: i.menuItemId!, qty: i.quantity }));
                      const reorderHref =
                        reorderItems.length > 0
                          ? `/restaurants/${order.areaSlug}/${order.restaurantSlug}?reorder=${encodeURIComponent(
                              JSON.stringify(reorderItems)
                            )}`
                          : `/restaurants/${order.areaSlug}/${order.restaurantSlug}`;

                      return (
                        <div
                          key={order.id}
                          className="rounded-2xl border border-zinc-200 p-4 transition hover:border-rose-200"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-extrabold text-zinc-900">
                              {order.orderCode}
                            </span>
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-800">
                              {order.status.replace(/_/g, " ")}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-bold text-zinc-900">
                            {order.restaurantName}
                          </p>
                          <p className="mt-1 text-xs text-zinc-500">
                            {order.items
                              .map((i) => `${i.quantity}x ${i.itemName}`)
                              .join(", ")}
                          </p>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 text-xs">
                            <div>
                              <span className="text-zinc-400">
                                {new Date(order.createdAt).toLocaleDateString()}
                              </span>
                              <span className="mx-1.5 text-zinc-300">•</span>
                              <span className="font-extrabold text-zinc-900">
                                Rs. {order.totalPkr.toLocaleString()}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/track?code=${encodeURIComponent(
                                  order.orderCode
                                )}&phone=${encodeURIComponent(user.phone)}`}
                                className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-bold text-zinc-700 hover:bg-zinc-50"
                              >
                                Track
                              </Link>
                              <Link
                                href={reorderHref}
                                className="rounded-lg bg-[#E4002B] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#C20024]"
                              >
                                Order Again
                              </Link>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              {/* My Reviews & Restaurant Replies */}
              <section
                id="reviews"
                className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-base font-extrabold text-zinc-900">
                    <MessageSquareReply className="h-4 w-4 text-[#E4002B]" />
                    <span>My Reviews &amp; Replies</span>
                  </h2>
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-[#E4002B]">
                    {reviews.length}
                  </span>
                </div>

                {replyError && (
                  <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    {replyError}
                  </p>
                )}

                <div className="mt-4 space-y-3">
                  {reviews.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/70 p-6 text-center">
                      <p className="text-xs font-semibold text-zinc-600">
                        You haven&apos;t written any restaurant reviews yet.
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-400">
                        When a restaurant replies to your review, it will show
                        up right here and you can reply back!
                      </p>
                    </div>
                  ) : (
                    reviews.map((rv) => (
                      <article
                        key={rv.id}
                        className="rounded-2xl border border-zinc-200 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link
                            href={`/restaurants/${rv.areaSlug}/${rv.restaurantSlug}`}
                            className="text-sm font-extrabold text-zinc-900 hover:text-[#E4002B]"
                          >
                            {rv.restaurantName}
                          </Link>
                          <div className="flex items-center gap-1.5">
                            {rv.partnerReply && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                Restaurant Replied
                              </span>
                            )}
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {rv.rating}/5
                            </span>
                          </div>
                        </div>

                        <p className="mt-2 text-xs leading-relaxed text-zinc-700">
                          {rv.comment || `Rated ${rv.rating} out of 5 stars.`}
                        </p>

                        {rv.partnerReply && (
                          <div className="mt-3 rounded-xl border border-rose-100 bg-rose-50/70 p-3">
                            <p className="text-[11px] font-extrabold text-[#E4002B]">
                              Reply from {rv.restaurantName}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-zinc-700">
                              {rv.partnerReply}
                            </p>
                          </div>
                        )}

                        {rv.customerReply && replyingReviewId !== rv.id && (
                          <div className="mt-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                            <p className="text-[11px] font-extrabold text-zinc-700">
                              Your Reply
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                              {rv.customerReply}
                            </p>
                          </div>
                        )}

                        {rv.partnerReply && replyingReviewId !== rv.id && (
                          <div className="mt-2.5 flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyingReviewId(rv.id);
                                setReplyDraft(rv.customerReply ?? "");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-700 hover:border-rose-200 hover:bg-rose-50 hover:text-[#E4002B]"
                            >
                              <MessageSquareReply className="h-3 w-3" />
                              <span>
                                {rv.customerReply
                                  ? "Edit Your Reply"
                                  : "Reply Back"}
                              </span>
                            </button>
                          </div>
                        )}

                        {replyingReviewId === rv.id && (
                          <div className="mt-3 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                            <textarea
                              rows={2}
                              maxLength={400}
                              value={replyDraft}
                              onChange={(e) => setReplyDraft(e.target.value)}
                              placeholder={`Write a reply to ${rv.restaurantName}...`}
                              className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#E4002B]"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingReviewId(null);
                                  setReplyDraft("");
                                }}
                                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-600 hover:bg-zinc-100"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={
                                  savingReplyId === rv.id ||
                                  replyDraft.trim().length === 0
                                }
                                onClick={() => void handleCustomerReply(rv.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#E4002B] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#C20024] disabled:opacity-50"
                              >
                                <Send className="h-3 w-3" />
                                <span>Send Reply</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    ))
                  )}
                </div>
              </section>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
