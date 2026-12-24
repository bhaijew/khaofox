"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ChevronRight,
  Gift,
  HelpCircle,
  LogOut,
  MapPin,
  Package,
  ReceiptText,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Store,
  User,
  UtensilsCrossed,
  X,
} from "lucide-react";
import type { PublicRestaurant, PublicSearchDish } from "@/lib/restaurants";

export type MobileAppTab = "food" | "search" | "carts" | "account";

interface SavedShopCart {
  slug: string;
  restaurant?: PublicRestaurant;
  itemCount: number;
}

const RECENT_SEARCH_KEY = "khaofox_recent_searches";

const POPULAR_SEARCH_TERMS = [
  "Crown Crust",
  "Zinger",
  "Shawarma",
  "Nuggets",
  "Deal",
  "Malai Boti",
  "Fries",
];

interface KhaofoxMobileAppShellProps {
  activeTab: MobileAppTab;
  onTabChange: (tab: MobileAppTab) => void;
  selectedAreaLabel: string;
  fulfillmentMode: "delivery" | "pickup";
  searchQuery: string;
  onSearchChange: (q: string) => void;
  categories: ReadonlyArray<{ id: string; label: string; image: string }>;
  onSelectCategory: (catId: string) => void;
  restaurants: PublicRestaurant[];
  matchingDishes: Array<{
    dish: PublicSearchDish;
    isOpen: boolean;
    deliveryTimeMins: number;
  }>;
  customerUser: {
    name: string;
    phone: string;
    email: string;
  } | null;
  pastOrdersCount: number;
  referralEnabled: boolean;
  onOpenAuth: (mode: "login" | "signup") => void;
  onLogout: () => void;
  onOpenLocationSheet: () => void;
}

function readAllSavedCarts(restaurants: PublicRestaurant[]): SavedShopCart[] {
  if (typeof window === "undefined") return [];
  const list: SavedShopCart[] = [];
  const bySlug = new Map(restaurants.map((r) => [r.slug, r]));
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith("khaofox_cart:")) continue;
      const slug = key.slice("khaofox_cart:".length);
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { cart?: Record<string, number> };
      const cart = parsed?.cart;
      if (!cart || typeof cart !== "object") continue;
      const itemCount = Object.values(cart).reduce(
        (sum, qty) => sum + (typeof qty === "number" && qty > 0 ? qty : 0),
        0
      );
      if (itemCount > 0) {
        list.push({
          slug,
          restaurant: bySlug.get(slug),
          itemCount,
        });
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return list;
}

export function KhaofoxMobileAppShell({
  activeTab,
  onTabChange,
  selectedAreaLabel,
  fulfillmentMode,
  searchQuery,
  onSearchChange,
  categories,
  onSelectCategory,
  restaurants,
  matchingDishes,
  customerUser,
  pastOrdersCount,
  referralEnabled,
  onOpenAuth,
  onLogout,
  onOpenLocationSheet,
}: KhaofoxMobileAppShellProps) {
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [savedCarts, setSavedCarts] = useState<SavedShopCart[]>([]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(RECENT_SEARCH_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) {
            setRecentSearches(
              parsed.filter((x): x is string => typeof x === "string").slice(0, 6)
            );
          }
        }
      } catch {
        // Ignore
      }
      setSavedCarts(readAllSavedCarts(restaurants));
    });
    return () => {
      active = false;
    };
  }, [restaurants, activeTab]);

  function saveRecentSearch(term: string) {
    const clean = term.trim();
    if (clean.length < 2) return;
    const next = [
      clean,
      ...recentSearches.filter((t) => t.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, 6);
    setRecentSearches(next);
    try {
      window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }

  function clearRecentSearches() {
    setRecentSearches([]);
    try {
      window.localStorage.removeItem(RECENT_SEARCH_KEY);
    } catch {
      // Ignore
    }
  }

  const totalCartItems = savedCarts.reduce((s, c) => s + c.itemCount, 0);

  return (
    <>
      {/* FULL-SCREEN MOBILE OVERLAY: SEARCH TAB */}
      {activeTab === "search" && (
        <div className="fixed inset-0 z-30 flex flex-col bg-white pb-24 md:hidden">
          <div className="border-b border-zinc-100 px-4 pt-4 pb-3">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-zinc-400" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && searchQuery.trim()) {
                    saveRecentSearch(searchQuery);
                  }
                }}
                placeholder="Search Khaofox — Pizza, Zinger, Deals..."
                className="w-full rounded-full border border-zinc-200 bg-zinc-50 py-2.5 pr-9 pl-10 text-sm font-medium text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-[#E11D48] focus:bg-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search"
                  className="absolute right-3 rounded-full p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto px-4 py-4">
            {/* Live Direct Dish Matches while typing */}
            {searchQuery.trim().length >= 2 ? (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-zinc-900">
                    Matching Dishes ({matchingDishes.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      saveRecentSearch(searchQuery);
                      onTabChange("food");
                      setTimeout(() => {
                        document
                          .getElementById("restaurants-list")
                          ?.scrollIntoView({ behavior: "smooth" });
                      }, 80);
                    }}
                    className="text-xs font-bold text-[#E11D48]"
                  >
                    See all in list →
                  </button>
                </div>

                {matchingDishes.length === 0 ? (
                  <p className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6 text-center text-xs font-medium text-zinc-500">
                    No dishes found for &ldquo;{searchQuery.trim()}&rdquo;. Try Pizza, Zinger, Shawarma, or Deal.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {matchingDishes.slice(0, 14).map(({ dish, isOpen }) => (
                      <Link
                        key={`ms-${dish.id}`}
                        href={`/restaurants/${dish.areaSlug}/${dish.restaurantSlug}?mode=${fulfillmentMode}&item=${encodeURIComponent(dish.id)}`}
                        onClick={() => saveRecentSearch(searchQuery)}
                        className="flex items-center gap-3 rounded-2xl border border-zinc-200/80 bg-white p-2.5 shadow-2xs transition active:scale-[0.99]"
                      >
                        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-zinc-100">
                          <Image
                            src={dish.imageUrl ?? "/categories/pizza.jpg"}
                            alt={dish.name}
                            width={56}
                            height={56}
                            unoptimized={Boolean(
                              dish.imageUrl?.startsWith("data:") ||
                                dish.imageUrl?.startsWith("/api/media/")
                            )}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-extrabold text-zinc-900">
                              {dish.name}
                            </p>
                            {dish.isDeal && (
                              <span className="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-extrabold text-[#E11D48] uppercase">
                                Deal
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[11px] font-medium text-zinc-500">
                            {dish.restaurantName} • {dish.areaName}
                            {!isOpen && " • Closed"}
                          </p>
                          <p className="mt-0.5 text-xs font-extrabold text-[#E11D48]">
                            {dish.hasVariants ? "From " : ""}Rs.{" "}
                            {dish.pricePkr.toLocaleString()}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-extrabold text-[#E11D48]">
                          Order
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Cuisines Horizontal Strip */}
                <div>
                  <h2 className="text-base font-extrabold text-zinc-900">
                    Cuisines
                  </h2>
                  <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-1">
                    {categories
                      .filter((c) => c.id !== "All")
                      .map((cat) => (
                        <button
                          key={`sc-${cat.id}`}
                          type="button"
                          onClick={() => {
                            onSelectCategory(cat.id);
                            onTabChange("food");
                          }}
                          className="flex w-16 shrink-0 flex-col items-center gap-1.5 text-center"
                        >
                          <div className="h-15 w-15 overflow-hidden rounded-2xl bg-[#F5F5F5] p-1">
                            <Image
                              src={cat.image}
                              alt={cat.label}
                              width={60}
                              height={60}
                              className="h-full w-full rounded-xl object-cover"
                            />
                          </div>
                          <span className="text-[11px] font-bold text-zinc-800">
                            {cat.label}
                          </span>
                        </button>
                      ))}
                  </div>
                </div>

                {/* Recent Searches */}
                {recentSearches.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-extrabold text-zinc-900">
                        Recent searches
                      </h2>
                      <button
                        type="button"
                        onClick={clearRecentSearches}
                        className="text-xs font-bold text-zinc-600 hover:text-[#E11D48]"
                      >
                        Clear All
                      </button>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {recentSearches.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => onSearchChange(term)}
                          className="rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-800 transition hover:border-[#E11D48] hover:text-[#E11D48]"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Popular Kitchens */}
                <div>
                  <h2 className="text-base font-extrabold text-zinc-900">
                    Popular Kitchens
                  </h2>
                  <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-1">
                    {restaurants.slice(0, 8).map((r) => {
                      const img = r.logoUrl ?? r.bannerUrl ?? "/categories/pizza.jpg";
                      return (
                        <Link
                          key={`pk-${r.id}`}
                          href={`/restaurants/${r.areaSlug}/${r.slug}?mode=${fulfillmentMode}`}
                          className="w-28 shrink-0"
                        >
                          <div className="relative h-24 w-28 overflow-hidden rounded-2xl border border-zinc-200/80 bg-zinc-50">
                            <Image
                              src={img}
                              alt={r.name}
                              width={112}
                              height={96}
                              unoptimized={
                                img.startsWith("data:") ||
                                img.startsWith("/api/media/")
                              }
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <p className="mt-1.5 truncate text-xs font-extrabold text-zinc-900">
                            {r.name}
                          </p>
                          <p className="text-[11px] font-medium text-zinc-500">
                            From {r.deliveryTimeMins} min
                          </p>
                        </Link>
                      );
                    })}
                  </div>
                </div>

                {/* Popular Searches Chips */}
                <div>
                  <h2 className="text-base font-extrabold text-zinc-900">
                    Popular searches on Khaofox
                  </h2>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {POPULAR_SEARCH_TERMS.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          onSearchChange(term);
                          saveRecentSearch(term);
                        }}
                        className="rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-800 transition hover:border-[#E11D48] hover:text-[#E11D48]"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* FULL-SCREEN MOBILE OVERLAY: ALL CARTS TAB */}
      {activeTab === "carts" && (
        <div className="fixed inset-0 z-30 flex flex-col bg-white pb-24 md:hidden">
          <div className="border-b border-zinc-100 px-4 pt-5 pb-3.5">
            <h1 className="text-xl font-extrabold text-zinc-900">All carts</h1>
            <button
              type="button"
              onClick={onOpenLocationSheet}
              className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500"
            >
              <span>Deliver to:</span>
              <strong className="text-zinc-900">{selectedAreaLabel}</strong>
            </button>
          </div>

          <div className="flex flex-1 flex-col overflow-y-auto px-4 py-5">
            {savedCarts.length === 0 ? (
              <div className="my-auto flex flex-col items-center justify-center px-6 text-center">
                <div className="relative flex h-28 w-28 items-center justify-center rounded-full bg-rose-50">
                  <Image
                    src="/icons/khaofox-app-192.png"
                    alt="Khaofox"
                    width={76}
                    height={76}
                    className="h-18 w-18 rounded-2xl object-contain shadow-sm"
                  />
                  <span className="absolute -right-1 -bottom-1 flex h-9 w-9 items-center justify-center rounded-full bg-[#E11D48] text-white shadow-md">
                    <ShoppingBag className="h-4 w-4" />
                  </span>
                </div>
                <h2 className="mt-5 text-2xl font-extrabold text-zinc-900">
                  Hungry?
                </h2>
                <p className="mt-1.5 text-sm text-zinc-500">
                  You haven&apos;t added anything to your cart yet!
                </p>
                <button
                  type="button"
                  onClick={() => onTabChange("food")}
                  className="mt-5 rounded-xl bg-[#E11D48] px-7 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#BE123C] active:scale-95"
                >
                  Browse Food
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {savedCarts.map((entry) => {
                  const rest = entry.restaurant;
                  const href = rest
                    ? `/restaurants/${rest.areaSlug}/${rest.slug}?mode=${fulfillmentMode}`
                    : `/restaurants/${entry.slug}`;
                  const img =
                    rest?.logoUrl ?? rest?.bannerUrl ?? "/categories/pizza.jpg";
                  return (
                    <Link
                      key={entry.slug}
                      href={href}
                      className="flex items-center gap-3.5 rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-2xs transition active:scale-[0.99]"
                    >
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-zinc-100 bg-zinc-50">
                        <Image
                          src={img}
                          alt={rest?.name ?? entry.slug}
                          width={56}
                          height={56}
                          unoptimized={
                            img.startsWith("data:") ||
                            img.startsWith("/api/media/")
                          }
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-extrabold text-zinc-900">
                          {rest?.name ?? entry.slug}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-[#E11D48]">
                          {entry.itemCount}{" "}
                          {entry.itemCount === 1 ? "item" : "items"} in cart
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#E11D48] px-3 py-2 text-xs font-bold text-white">
                        Checkout
                        <ChevronRight className="h-3.5 w-3.5" />
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* FULL-SCREEN MOBILE OVERLAY: ACCOUNT TAB */}
      {activeTab === "account" && (
        <div className="fixed inset-0 z-30 flex flex-col bg-zinc-50/70 pb-24 md:hidden">
          <div className="flex items-center justify-between border-b border-zinc-100 bg-white px-4 pt-5 pb-3.5">
            <h1 className="text-xl font-extrabold text-zinc-900">Account</h1>
            <Link
              href="/profile"
              aria-label="Account settings"
              className="rounded-full p-2 text-zinc-600 hover:bg-zinc-100"
            >
              <Settings className="h-5 w-5" />
            </Link>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
            {/* Greeting / Guest Sign-In */}
            {customerUser ? (
              <div>
                <h2 className="text-2xl font-extrabold text-zinc-900">
                  {customerUser.name}
                </h2>
                <Link
                  href="/profile"
                  className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-zinc-600 underline underline-offset-4 hover:text-[#E11D48]"
                >
                  View profile
                </Link>
              </div>
            ) : (
              <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs">
                <h2 className="text-lg font-extrabold text-zinc-900">
                  Welcome to Khaofox!
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Sign in with WhatsApp or Email to place fast orders and track live delivery.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenAuth("login")}
                    className="rounded-xl border border-zinc-300 bg-white py-2.5 text-xs font-bold text-zinc-800"
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth("signup")}
                    className="rounded-xl bg-[#E11D48] py-2.5 text-xs font-extrabold text-white"
                  >
                    Sign up
                  </button>
                </div>
              </div>
            )}

            {/* Signature Khaofox Promo Banner Card */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#E11D48] via-[#BE123C] to-[#881337] p-4 text-white shadow-md">
              <div className="relative z-10 max-w-[75%]">
                <p className="text-sm font-extrabold leading-snug">
                  {referralEnabled
                    ? "Invite friends & earn Rs. 150 OFF on Khaofox!"
                    : "Order direct from local kitchens — Zero hidden fees!"}
                </p>
                <Link
                  href={referralEnabled ? "/referral" : "/track"}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-rose-100 hover:text-white"
                >
                  <span>{referralEnabled ? "Invite now" : "Track live order"}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <Sparkles className="pointer-events-none absolute top-3 right-3 h-14 w-14 text-white/20" />
            </div>

            {/* 3 Quick Action Square Tiles (Orders / Track / Addresses) */}
            <div className="grid grid-cols-3 gap-2.5">
              <Link
                href="/profile#orders"
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-zinc-200 bg-white py-4 shadow-2xs transition active:scale-95"
              >
                <ReceiptText className="h-5 w-5 text-zinc-800" />
                <span className="text-xs font-bold text-zinc-800">
                  Orders{pastOrdersCount > 0 ? ` (${pastOrdersCount})` : ""}
                </span>
              </Link>
              <Link
                href="/track"
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-zinc-200 bg-white py-4 shadow-2xs transition active:scale-95"
              >
                <Package className="h-5 w-5 text-zinc-800" />
                <span className="text-xs font-bold text-zinc-800">Track</span>
              </Link>
              <Link
                href="/profile"
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-zinc-200 bg-white py-4 shadow-2xs transition active:scale-95"
              >
                <MapPin className="h-5 w-5 text-zinc-800" />
                <span className="text-xs font-bold text-zinc-800">Addresses</span>
              </Link>
            </div>

            {/* Perks & More List */}
            <div>
              <h3 className="mb-2 text-sm font-extrabold text-zinc-900">
                Perks &amp; More
              </h3>
              <div className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
                {referralEnabled && (
                  <Link
                    href="/referral"
                    className="flex items-center justify-between px-4 py-3.5 text-sm font-semibold text-zinc-800"
                  >
                    <span className="flex items-center gap-3">
                      <Gift className="h-4 w-4 text-[#E11D48]" />
                      <span>Invite friends (Rs. 150 OFF)</span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-zinc-400" />
                  </Link>
                )}
                <Link
                  href="/partner/register"
                  className="flex items-center justify-between px-4 py-3.5 text-sm font-semibold text-zinc-800"
                >
                  <span className="flex items-center gap-3">
                    <Store className="h-4 w-4 text-[#E11D48]" />
                    <span>Join as Restaurant (2 Months Free)</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-zinc-400" />
                </Link>
                <Link
                  href="/partner/login"
                  className="flex items-center justify-between px-4 py-3.5 text-sm font-semibold text-zinc-800"
                >
                  <span className="flex items-center gap-3">
                    <UtensilsCrossed className="h-4 w-4 text-zinc-600" />
                    <span>Partner Dashboard Login</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-zinc-400" />
                </Link>
                <Link
                  href="/faq"
                  className="flex items-center justify-between px-4 py-3.5 text-sm font-semibold text-zinc-800"
                >
                  <span className="flex items-center gap-3">
                    <HelpCircle className="h-4 w-4 text-zinc-600" />
                    <span>Help &amp; FAQ</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-zinc-400" />
                </Link>
                {customerUser && (
                  <button
                    type="button"
                    onClick={() => {
                      onLogout();
                      onTabChange("food");
                    }}
                    className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-bold text-[#E11D48]"
                  >
                    <span className="flex items-center gap-3">
                      <LogOut className="h-4 w-4" />
                      <span>Log out</span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-rose-300" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* NATIVE-APP FLOATING PILL BOTTOM NAVIGATION BAR (Mobile Only) */}
      <nav
        aria-label="Mobile app navigation"
        className="fixed right-3 bottom-3 left-3 z-40 grid grid-cols-5 items-center rounded-full border border-zinc-200/80 bg-white/95 px-1.5 py-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.12)] backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => onTabChange("food")}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold transition ${
            activeTab === "food"
              ? "bg-rose-50 text-[#E11D48]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <UtensilsCrossed className="h-4 w-4" strokeWidth={2.2} />
          <span>Food</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange("search")}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold transition ${
            activeTab === "search"
              ? "bg-rose-50 text-[#E11D48]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <Search className="h-4 w-4" strokeWidth={2.2} />
          <span>Search</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange("carts")}
          className={`relative flex flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold transition ${
            activeTab === "carts"
              ? "bg-rose-50 text-[#E11D48]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <ShoppingBag className="h-4 w-4" strokeWidth={2.2} />
          <span>Carts</span>
          {totalCartItems > 0 && (
            <span className="absolute top-0.5 right-3 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E11D48] px-1 text-[9px] font-extrabold text-white">
              {totalCartItems}
            </span>
          )}
        </button>

        <Link
          href="/track"
          className="flex flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold text-zinc-500 transition hover:text-zinc-900"
        >
          <Package className="h-4 w-4" strokeWidth={2.2} />
          <span>Track</span>
        </Link>

        <button
          type="button"
          onClick={() => onTabChange("account")}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold transition ${
            activeTab === "account"
              ? "bg-rose-50 text-[#E11D48]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <User className="h-4 w-4" strokeWidth={2.2} />
          <span>Account</span>
        </button>
      </nav>
    </>
  );
}
