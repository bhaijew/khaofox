"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SavedCustomerAddress } from "@/app/api/customer/addresses/route";
import type { RestaurantReview } from "@/app/api/reviews/route";
import { OrderStatusPushButton } from "@/components/CustomerExtrasModal";
import {
  CustomerQuickLoginModal,
  type AuthenticatedCustomer,
} from "@/components/CustomerQuickLoginModal";
import {
  ArrowLeft,
  BadgePercent,
  Bike,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Flame,
  Heart,
  LocateFixed,
  Lock,
  MapPin,
  Minus,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Store,
  UploadCloud,
  User,
  Utensils,
  X,
} from "lucide-react";
import {
  calculateDeliveryPricing,
  getEffectiveDeliveryTimeMins,
  haversineKm,
} from "@/lib/delivery-pricing";
import {
  findDhokAmbVillageById,
  findNearestDhokAmbVillage,
  getVillagesForRestaurant,
  isVillageDeliveryRestaurant,
} from "@/lib/dhok-amb-villages";
import { compressImageFile } from "@/lib/image-compress";
import type { MenuItem, RestaurantDetail } from "@/lib/restaurants";
import {
  computeEffectiveIsOpen,
  formatStoreHours,
  getClosedBannerMessage,
} from "@/lib/store-hours";

interface RestaurantViewProps {
  restaurant: RestaurantDetail;
}

const CATEGORY_IMAGE_MAP: Record<string, string> = {
  biryani: "/categories/biryani.jpg",
  zinger: "/categories/zinger.jpg",
  burger: "/menu/burger-zinger.jpg",
  burgers: "/menu/burger-zinger.jpg",
  pizza: "/menu/pizza-fajita.jpg",
  "regular pizza": "/menu/pizza-fajita.jpg",
  "special pizza": "/menu/pizza-crown.jpg",
  shawarma: "/menu/shawarma.jpg",
  "paratha roll": "/menu/paratha-roll.jpg",
  pasta: "/menu/pasta.jpg",
  "fries & snacks": "/menu/fries-loaded.jpg",
  beverages: "/menu/beverages.jpg",
  karahi: "/categories/karahi.jpg",
  bbq: "/categories/bbq.jpg",
  chai: "/categories/chai.jpg",
  desserts: "/categories/desserts.jpg",
};

function getCategoryImage(category: string, itemName = "", isDeal = false): string {
  const cat = category.trim().toLowerCase();
  const name = itemName.trim().toLowerCase();
  const text = `${cat} ${name}`;

  if (isDeal || cat.includes("deal")) {
    if (cat.includes("birthday") || cat.includes("family")) {
      return "/menu/deal-family-birthday.jpg";
    }
    if (
      cat.includes("double") ||
      cat.includes("triple") ||
      cat.includes("bumper") ||
      cat.includes("midnight")
    ) {
      return "/menu/deal-multi-pizza.jpg";
    }
    if (cat.includes("super") || text.includes("pizza")) {
      return "/menu/deal-pizza-combo.jpg";
    }
    if (text.includes("shawarma")) {
      return "/menu/deal-shawarma-combo.jpg";
    }
    return "/menu/deal-burger-combo.jpg";
  }

  if (text.includes("malai") && text.includes("pizza")) return "/menu/pizza-malai.jpg";
  if (text.includes("crown") || text.includes("stuffed") || text.includes("kabab") || cat.includes("special pizza")) {
    return "/menu/pizza-crown.jpg";
  }
  if (text.includes("cheese lover") || text.includes("creamy malai")) return "/menu/pizza-malai.jpg";
  if (cat.includes("pizza") || name.includes("pizza")) return "/menu/pizza-fajita.jpg";
  if (text.includes("shawarma")) return "/menu/shawarma.jpg";
  if (text.includes("paratha") || text.includes("roll")) return "/menu/paratha-roll.jpg";
  if (text.includes("pasta")) return "/menu/pasta.jpg";
  if (text.includes("wing") || text.includes("nugget")) return "/menu/wings-nuggets.jpg";
  if (text.includes("fries")) return "/menu/fries-loaded.jpg";
  if (text.includes("drink") || text.includes("beverage") || text.includes("cola") || text.includes("litre")) {
    return "/menu/beverages.jpg";
  }
  if (text.includes("zinger") || text.includes("burger")) return "/menu/burger-zinger.jpg";

  return CATEGORY_IMAGE_MAP[cat] ?? "/categories/all.jpg";
}

function getRestaurantLogoImage(categories: string[]): string {
  if (categories.length > 0) {
    return getCategoryImage(categories[0]);
  }
  return "/categories/all.jpg";
}

export function RestaurantView({ restaurant }: RestaurantViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [menuSearch, setMenuSearch] = useState<string>("");
  const [isFavorite, setIsFavorite] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      const raw = window.localStorage.getItem("khaofox_favorites");
      if (!raw) return false;
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) && parsed.includes(restaurant.id);
    } catch {
      return false;
    }
  });
  const [shareCopied, setShareCopied] = useState<boolean>(false);

  const toggleFavoriteRestaurant = () => {
    setIsFavorite((prev) => {
      const next = !prev;
      try {
        const raw = window.localStorage.getItem("khaofox_favorites");
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        const list = Array.isArray(parsed)
          ? parsed.filter((x): x is string => typeof x === "string")
          : [];
        const updated = next
          ? Array.from(new Set([...list, restaurant.id]))
          : list.filter((id) => id !== restaurant.id);
        window.localStorage.setItem("khaofox_favorites", JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleShareRestaurant = async () => {
    const shareUrl =
      typeof window !== "undefined" ? window.location.href : "";
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: `${restaurant.name} — Khaofox`,
          text: `Order fresh food from ${restaurant.name} (${restaurant.areaName}) on Khaofox!`,
          url: shareUrl,
        });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard && shareUrl) {
        await navigator.clipboard.writeText(shareUrl);
        setShareCopied(true);
        window.setTimeout(() => setShareCopied(false), 2200);
      }
    } catch {
      // User cancelled share sheet
    }
  };
  const [orderType, setOrderType] = useState<"delivery" | "pickup" | "dine_in">(() => {
    if (!restaurant.deliveryEnabled && restaurant.pickupEnabled) return "pickup";
    if (restaurant.deliveryEnabled && !restaurant.pickupEnabled) return "delivery";
    if (typeof window === "undefined") return "delivery";
    const mode = new URLSearchParams(window.location.search).get("mode");
    return mode === "pickup" ? "pickup" : "delivery";
  });
  const cartStorageKey = `khaofox_cart:${restaurant.slug}`;
  const [cart, setCart] = useState<Record<string, number>>(() => {
    if (typeof window === "undefined") return {};
    const raw = new URLSearchParams(window.location.search).get("reorder");
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Array<{ id?: unknown; qty?: unknown }>;
        if (Array.isArray(parsed)) {
          const next: Record<string, number> = {};
          for (const item of parsed) {
            if (
              item &&
              typeof item.id === "string" &&
              typeof item.qty === "number" &&
              item.qty > 0
            ) {
              next[item.id] = Math.min(50, Math.round(item.qty));
            }
          }
          if (Object.keys(next).length > 0) return next;
        }
      } catch {
        // Fallback to saved cart
      }
    }
    try {
      const saved = window.localStorage.getItem(`khaofox_cart:${restaurant.slug}`);
      if (saved) {
        const parsed = JSON.parse(saved) as { cart?: Record<string, number> };
        if (parsed.cart && typeof parsed.cart === "object") {
          return parsed.cart;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return {};
  });
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountPkr: number;
  } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [applyingPromo, setApplyingPromo] = useState(false);
  const [addonsExtraByItem, setAddonsExtraByItem] = useState<
    Record<string, { summary: string; extraPkr: number; addonNames: string[] }>
  >(() => {
    if (typeof window === "undefined") return {};
    try {
      const saved = window.localStorage.getItem(`khaofox_cart:${restaurant.slug}`);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          addons?: Record<string, { summary: string; extraPkr: number; addonNames: string[] }>;
        };
        if (parsed.addons && typeof parsed.addons === "object") return parsed.addons;
      }
    } catch {
      // Ignore
    }
    return {};
  });
  const [variantByItem, setVariantByItem] = useState<
    Record<string, { name: string; pricePkr: number }>
  >(() => {
    if (typeof window === "undefined") return {};
    try {
      const saved = window.localStorage.getItem(`khaofox_cart:${restaurant.slug}`);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          variants?: Record<string, { name: string; pricePkr: number }>;
        };
        if (parsed.variants && typeof parsed.variants === "object") return parsed.variants;
      }
    } catch {
      // Ignore
    }
    return {};
  });
  const [selectedProduct, setSelectedProduct] = useState<MenuItem | null>(null);
  const [selectedVariantName, setSelectedVariantName] = useState<string>("");
  const [modalQuantity, setModalQuantity] = useState(1);
  const [selectedAddons, setSelectedAddons] = useState<
    Record<string, { name: string; pricePkr: number }>
  >({});

  // Deep-link support: when arriving from Homepage Direct Dish Search (?item=<id>), auto-open that dish's order popup
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const targetItemId = params.get("item");
    if (!targetItemId) return;
    const matched = restaurant.menuItems.find(
      (m) => m.id === targetItemId && m.isAvailable
    );
    if (!matched) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setSelectedProduct(matched);
      setModalQuantity(1);
      setSelectedAddons({});
      setSelectedVariantName(matched.variants?.[0]?.name ?? "");
      params.delete("item");
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
      window.history.replaceState(null, "", nextUrl);
    });
    return () => {
      active = false;
    };
  }, [restaurant.menuItems]);
  const [savedAddresses, setSavedAddresses] = useState<SavedCustomerAddress[]>([]);
  const [scheduleMode, setScheduleMode] = useState<"now" | "later">("now");
  const [scheduledForInput, setScheduledForInput] = useState<string>("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [dineInModalOpen, setDineInModalOpen] = useState(false);
  const [villageModalOpen, setVillageModalOpen] = useState(false);
  const [villageSearch, setVillageSearch] = useState("");
  const villageList = useMemo(
    () => getVillagesForRestaurant(restaurant.slug),
    [restaurant.slug]
  );
  const [selectedVillageId, setSelectedVillageId] = useState<string>(
    () => getVillagesForRestaurant(restaurant.slug)[0]?.id ?? "dhok-amb"
  );
  const manualVillageRef = useRef(false);
  const hasManualAddressRef = useRef(false);
  const lastGeocodedCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const [loggedInCustomer, setLoggedInCustomer] =
    useState<AuthenticatedCustomer | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [customerLat, setCustomerLat] = useState<number | null>(null);
  const [customerLng, setCustomerLng] = useState<number | null>(null);
  const [locationSource, setLocationSource] = useState<"gps" | "saved">("gps");
  const [locatingAddress, setLocatingAddress] = useState(false);
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<
    "cod" | "easypaisa" | "jazzcash"
  >("cod");
  const [paymentTid, setPaymentTid] = useState("");
  const [paymentProofUrl, setPaymentProofUrl] = useState<string | null>(null);
  const [copiedAccount, setCopiedAccount] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderCode: string;
    totalPkr: number;
    paymentMethod: "cod" | "easypaisa" | "jazzcash";
  } | null>(null);

  const hasEasypaisa = Boolean(
    restaurant.onlinePaymentAllowed &&
      restaurant.onlinePaymentEnabled &&
      restaurant.easypaisaNumber?.trim()
  );
  const hasJazzcash = Boolean(
    restaurant.onlinePaymentAllowed &&
      restaurant.onlinePaymentEnabled &&
      restaurant.jazzcashNumber?.trim()
  );
  const hasOnlinePayment = hasEasypaisa || hasJazzcash;

  async function handlePaymentProofFile(file: File | null) {
    if (!file) return;
    setErrorMessage(null);
    try {
      const { dataUrl } = await compressImageFile(file, "proof");
      setPaymentProofUrl(dataUrl);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Please upload a valid PNG, JPG, or WebP screenshot."
      );
    }
  }

  function handleCopyAccount(num: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(num);
      setCopiedAccount(num);
      window.setTimeout(() => {
        setCopiedAccount((cur) => (cur === num ? null : cur));
      }, 2000);
    }
  }
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [isCategoryDrawerOpen, setIsCategoryDrawerOpen] = useState(false);

  // Real-time Store Status + Timings + Menu + Reviews state
  const [liveManualIsOpen, setLiveManualIsOpen] = useState(
    restaurant.manualIsOpen
  );
  const [liveOpeningTime, setLiveOpeningTime] = useState(
    restaurant.openingTime
  );
  const [liveClosingTime, setLiveClosingTime] = useState(
    restaurant.closingTime
  );
  const [liveEnforceSchedule, setLiveEnforceSchedule] = useState(
    restaurant.enforceSchedule
  );
  const [liveIsOpen, setLiveIsOpen] = useState(restaurant.isOpen);
  const [liveBusyMode, setLiveBusyMode] = useState(restaurant.busyMode);
  const [liveBusyExtraMins, setLiveBusyExtraMins] = useState(
    restaurant.busyExtraMins
  );
  const [liveDeliveryEnabled, setLiveDeliveryEnabled] = useState(
    restaurant.deliveryEnabled
  );
  const [livePickupEnabled, setLivePickupEnabled] = useState(
    restaurant.pickupEnabled
  );
  const [liveMenuItems, setLiveMenuItems] = useState<MenuItem[]>(
    restaurant.menuItems
  );
  const [liveRating, setLiveRating] = useState(restaurant.rating);
  const [liveReviewCount, setLiveReviewCount] = useState(restaurant.reviewCount);
  const [reviews, setReviews] = useState<RestaurantReview[]>([]);
  const [reviewName, setReviewName] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [showAllReviewsModal, setShowAllReviewsModal] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [customerReplyDraft, setCustomerReplyDraft] = useState("");
  const [savingCustomerReply, setSavingCustomerReply] = useState(false);
  const [customerReplyError, setCustomerReplyError] = useState<string | null>(
    null
  );

  async function handleSaveCustomerReviewReply(reviewId: string) {
    const trimmed = customerReplyDraft.trim();
    if (!trimmed) return;
    setSavingCustomerReply(true);
    setCustomerReplyError(null);
    const prevReviews = reviews;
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
    setCustomerReplyDraft("");
    try {
      const res = await fetch("/api/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, customerReply: trimmed }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setReviews(prevReviews);
        setCustomerReplyError(data.error ?? "Could not save your reply.");
      }
    } catch {
      setReviews(prevReviews);
      setCustomerReplyError("Network error while sending reply.");
    } finally {
      setSavingCustomerReply(false);
    }
  }
  const [nowMs, setNowMs] = useState<number | null>(null);
  const reviewsScrollRef = useRef<HTMLDivElement | null>(null);
  const categoryStripRef = useRef<HTMLDivElement | null>(null);

  function formatRelativeReviewDate(isoDate: string): string {
    if (nowMs === null) return new Date(isoDate).toLocaleDateString();
    const diffMs = nowMs - new Date(isoDate).getTime();
    if (!Number.isFinite(diffMs) || diffMs < 0) return "Recently";
    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (days === 0) return "Today";
    if (days === 1) return "1 day ago";
    if (days < 7) return `${days} days ago`;
    const weeks = Math.floor(days / 7);
    if (weeks < 5) return `${weeks} ${weeks === 1 ? "week" : "weeks"} ago`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months} ${months === 1 ? "month" : "months"} ago`;
    const years = Math.floor(days / 365);
    return `${years} ${years === 1 ? "year" : "years"} ago`;
  }

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active || typeof window === "undefined") return;
      try {
        const rawLive = window.localStorage.getItem("khaofox_live_location");
        if (rawLive) {
          const parsed = JSON.parse(rawLive) as {
            address?: string | null;
            latitude?: number;
            longitude?: number;
            updatedAt?: number;
          };
          const fresh =
            typeof parsed.updatedAt === "number" &&
            Date.now() - parsed.updatedAt < 1000 * 60 * 60 * 2;
          if (fresh) {
            if (parsed.address && parsed.address.trim().length >= 5) {
              setDeliveryAddress((prev) => prev || parsed.address!.trim());
            }
            if (
              typeof parsed.latitude === "number" &&
              typeof parsed.longitude === "number"
            ) {
              setCustomerLat(parsed.latitude);
              setCustomerLng(parsed.longitude);
            }
          }
        }
      } catch {
        // Ignore storage errors
      }
    });

    fetch("/api/customer/me", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: {
        customer?: AuthenticatedCustomer | null;
      }) => {
        if (!active) return;
        setAuthChecked(true);
        if (!data.customer) {
          setLoggedInCustomer(null);
          return;
        }
        setLoggedInCustomer(data.customer);
        setCustomerName((prev) => prev || data.customer!.name);
        setCustomerPhone((prev) => prev || data.customer!.phone);
        setDeliveryAddress((prev) => prev || data.customer!.defaultAddress || "");
        setReviewName((prev) => prev || data.customer!.name);

        // Fetch saved addresses only when the customer is actually logged in
        fetch("/api/customer/addresses", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((addrData: { addresses?: SavedCustomerAddress[] } | null) => {
            if (!active || !addrData?.addresses) return;
            setSavedAddresses(addrData.addresses);
          })
          .catch(() => {});
      })
      .catch(() => {
        if (active) setAuthChecked(true);
      });

    fetch(`/api/reviews?slug=${encodeURIComponent(restaurant.slug)}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data: { reviews?: RestaurantReview[] }) => {
        if (active && data.reviews) {
          setNowMs(Date.now());
          setReviews(data.reviews);
        }
      })
      .catch(() => {
        // Ignore
      });

    const applyLiveStatus = (payload: {
      manualIsOpen?: boolean;
      isOpen?: boolean;
      openingTime?: string;
      closingTime?: string;
      enforceSchedule?: boolean;
      busyMode?: boolean;
      busyExtraMins?: number;
      deliveryEnabled?: boolean;
      pickupEnabled?: boolean;
    }) => {
      if (!active) return;
      if (typeof payload.manualIsOpen === "boolean") {
        setLiveManualIsOpen(payload.manualIsOpen);
      }
      if (payload.openingTime) setLiveOpeningTime(payload.openingTime);
      if (payload.closingTime) setLiveClosingTime(payload.closingTime);
      if (typeof payload.enforceSchedule === "boolean") {
        setLiveEnforceSchedule(payload.enforceSchedule);
      }
      if (typeof payload.busyMode === "boolean") {
        setLiveBusyMode(payload.busyMode);
      }
      if (typeof payload.busyExtraMins === "number") {
        setLiveBusyExtraMins(payload.busyExtraMins);
      }
      if (typeof payload.deliveryEnabled === "boolean") {
        setLiveDeliveryEnabled(payload.deliveryEnabled);
        if (!payload.deliveryEnabled && (payload.pickupEnabled ?? true)) {
          setOrderType("pickup");
        }
      }
      if (typeof payload.pickupEnabled === "boolean") {
        setLivePickupEnabled(payload.pickupEnabled);
        if (!payload.pickupEnabled && (payload.deliveryEnabled ?? true)) {
          setOrderType("delivery");
        }
      }
      // Note: liveIsOpen is recomputed reactively in the dedicated wall-clock useEffect below
      // whenever liveManualIsOpen / liveOpeningTime / liveClosingTime / liveEnforceSchedule change.
    };

    const syncReviews = async () => {
      try {
        const res = await fetch(
          `/api/reviews?slug=${encodeURIComponent(restaurant.slug)}`,
          { cache: "no-store" }
        );
        if (!res.ok || !active) return;
        const data = (await res.json()) as { reviews?: RestaurantReview[] };
        if (active && data.reviews) {
          setNowMs(Date.now());
          setReviews(data.reviews);
          setLiveReviewCount(data.reviews.length);
          if (data.reviews.length === 0) {
            setLiveRating(0);
          } else {
            const sum = data.reviews.reduce((s, r) => s + r.rating, 0);
            setLiveRating(Number((sum / data.reviews.length).toFixed(1)));
          }
        }
      } catch {
        // Ignore transient errors
      }
    };

    const syncMenuAndStatus = async () => {
      try {
        const res = await fetch(
          `/api/restaurants/${encodeURIComponent(restaurant.slug)}/menu`,
          { cache: "no-store" }
        );
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          menuItems?: MenuItem[];
          rating?: number;
          reviewCount?: number;
          isOpen?: boolean;
          manualIsOpen?: boolean;
          openingTime?: string;
          closingTime?: string;
          enforceSchedule?: boolean;
        };
        if (data.menuItems) {
          setLiveMenuItems(data.menuItems);
        }
        if (typeof data.rating === "number") {
          setLiveRating(data.rating);
        }
        if (typeof data.reviewCount === "number") {
          setLiveReviewCount(data.reviewCount);
        }
        applyLiveStatus(data);
      } catch {
        // Ignore transient network errors
      }
    };

    // Instant Real-Time Store Open/Close, Timings & Reviews SSE stream (zero page refresh!)
    let es: EventSource | null = null;
    if (typeof EventSource !== "undefined") {
      es = new EventSource(
        `/api/restaurants/status/stream?slug=${encodeURIComponent(restaurant.slug)}`
      );
      es.addEventListener("snapshot", (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as {
            restaurants?: Array<{
              manualIsOpen: boolean;
              isOpen: boolean;
              openingTime: string;
              closingTime: string;
              enforceSchedule: boolean;
              rating?: number;
              reviewCount?: number;
            }>;
          };
          const match = parsed.restaurants?.[0];
          if (match) {
            applyLiveStatus(match);
            if (typeof match.rating === "number") setLiveRating(match.rating);
            if (typeof match.reviewCount === "number") {
              setLiveReviewCount(match.reviewCount);
            }
          }
        } catch {
          // Ignore
        }
      });
      es.addEventListener("status", (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as {
            manualIsOpen: boolean;
            isOpen: boolean;
            openingTime: string;
            closingTime: string;
            enforceSchedule: boolean;
          };
          if (parsed) applyLiveStatus(parsed);
        } catch {
          // Ignore
        }
      });
      es.addEventListener("review", (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as {
            rating?: number;
            reviewCount?: number;
          };
          if (typeof parsed.rating === "number") setLiveRating(parsed.rating);
          if (typeof parsed.reviewCount === "number") {
            setLiveReviewCount(parsed.reviewCount);
          }
          void syncReviews();
        } catch {
          // Ignore
        }
      });
    }

    // Immediately sync fresh status & timings on mount (bypasses any serverless SSR cache)
    void syncMenuAndStatus();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncMenuAndStatus();
        void syncReviews();
      }
    };
    window.addEventListener("focus", handleVisibility);
    document.addEventListener("visibilitychange", handleVisibility);

    // 8-second real-time menu, status & reviews fallback sync (only when tab is visible)
    let tick = 0;
    const menuTimer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      tick += 1;
      void syncMenuAndStatus();
      if (tick % 2 === 0) {
        void syncReviews();
      }
    }, 8_000);

    return () => {
      active = false;
      es?.close();
      window.removeEventListener("focus", handleVisibility);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(menuTimer);
    };
  }, [restaurant.slug]);

  // Real-time GPS location updates for live delivery distance & radius enforcement
  useEffect(() => {
    if (
      orderType !== "delivery" ||
      locationSource !== "gps" ||
      typeof navigator === "undefined" ||
      !("geolocation" in navigator)
    ) {
      return;
    }

    const handleCoords = (pos: GeolocationPosition) => {
      const nextLat = pos.coords.latitude;
      const nextLng = pos.coords.longitude;
      setCustomerLat(nextLat);
      setCustomerLng(nextLng);

      if (isVillageDeliveryRestaurant(restaurant.slug) && !manualVillageRef.current) {
        const nearestV = findNearestDhokAmbVillage(nextLat, nextLng, restaurant.slug);
        setSelectedVillageId(nearestV.id);
      }

      const prevGeo = lastGeocodedCoordsRef.current;
      const movedKm = prevGeo
        ? haversineKm(prevGeo.lat, prevGeo.lng, nextLat, nextLng)
        : Infinity;

      if (movedKm >= 0.15 && !hasManualAddressRef.current) {
        lastGeocodedCoordsRef.current = { lat: nextLat, lng: nextLng };
        void fetch(
          `/api/geocode/reverse?lat=${encodeURIComponent(
            nextLat
          )}&lng=${encodeURIComponent(nextLng)}`,
          { cache: "no-store" }
        )
          .then((res) => (res.ok ? res.json() : null))
          .then((geo: { address?: string } | null) => {
            if (geo?.address && !hasManualAddressRef.current) {
              setDeliveryAddress(geo.address);
            }
          })
          .catch(() => {
            // Ignore transient reverse-geocode errors
          });
      }
    };

    // Immediate fix so km distance + real place address load right away in cart
    navigator.geolocation.getCurrentPosition(
      handleCoords,
      () => {
        navigator.geolocation.getCurrentPosition(
          handleCoords,
          () => {},
          { enableHighAccuracy: false, maximumAge: 60_000, timeout: 8_000 }
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 7_000 }
    );

    const watchId = navigator.geolocation.watchPosition(
      handleCoords,
      () => {
        // Permission denied or unavailable; user can tap Live GPS
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10_000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [orderType, locationSource]);

  // Keep effective open/closed synced with wall clock every 2s when Auto-Schedule is ON
  useEffect(() => {
    const syncClock = () => {
      setLiveIsOpen(
        computeEffectiveIsOpen({
          manualIsOpen: liveManualIsOpen,
          openingTime: liveOpeningTime,
          closingTime: liveClosingTime,
          lastOrderTime: restaurant.lastOrderTime,
          enforceSchedule: liveEnforceSchedule,
        })
      );
    };
    syncClock();
    if (!liveEnforceSchedule) return;
    const clockTimer = window.setInterval(syncClock, 2_000);
    return () => window.clearInterval(clockTimer);
  }, [liveManualIsOpen, liveOpeningTime, liveClosingTime, restaurant.lastOrderTime, liveEnforceSchedule]);

  const categoryCounts = useMemo(() => {
    const getPriorityRank = (catName: string, isDealCat: boolean): number => {
      const c = catName.trim().toLowerCase();
      if (c === "regular pizza" || c === "pizza") return 1;
      if (c.includes("pizza") && !isDealCat) return 2;
      if (c.includes("burger") || c.includes("zinger")) return 3;
      if (
        c === "regular deals" ||
        c === "super deals" ||
        c === "value deals" ||
        c === "deals" ||
        c.includes("popular")
      ) {
        return 4;
      }
      if (c.includes("biryani") || c.includes("karahi") || c.includes("bbq")) return 5;
      if (c.includes("shawarma") || c.includes("paratha") || c.includes("roll")) return 6;
      if (c.includes("pasta") || c.includes("fries") || c.includes("wing") || c.includes("snack")) return 7;
      if (isDealCat || c.includes("deal")) return 8;
      if (c.includes("beverage") || c.includes("drink") || c.includes("chai") || c.includes("dessert")) return 9;
      return 7;
    };

    const map = new Map<
      string,
      {
        name: string;
        count: number;
        totalOrders: number;
        isDeal: boolean;
        previewImage: string;
      }
    >();

    for (const item of liveMenuItems) {
      const existing = map.get(item.category);
      if (existing) {
        existing.count += 1;
        existing.totalOrders += item.orderCount ?? 0;
        if (item.isDeal) existing.isDeal = true;
      } else {
        map.set(item.category, {
          name: item.category,
          count: 1,
          totalOrders: item.orderCount ?? 0,
          isDeal: Boolean(item.isDeal),
          previewImage:
            item.imageUrl ?? getCategoryImage(item.category, item.name, item.isDeal),
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.totalOrders !== a.totalOrders) return b.totalOrders - a.totalOrders;
      const rankDiff =
        getPriorityRank(a.name, a.isDeal) - getPriorityRank(b.name, b.isDeal);
      if (rankDiff !== 0) return rankDiff;
      return a.name.localeCompare(b.name);
    });
  }, [liveMenuItems]);

  const topFeaturedCategories = useMemo(() => {
    const topThree = categoryCounts.slice(0, 3);
    if (
      selectedCategory !== "All" &&
      !topThree.some((c) => c.name === selectedCategory)
    ) {
      const activeObj = categoryCounts.find((c) => c.name === selectedCategory);
      if (activeObj) return [activeObj, ...topThree.slice(0, 2)];
    }
    return topThree;
  }, [categoryCounts, selectedCategory]);

  const categoryOrderMap = useMemo(() => {
    const m = new Map<string, number>();
    categoryCounts.forEach((c, idx) => m.set(c.name, idx));
    return m;
  }, [categoryCounts]);

  const groupedMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    const filtered = liveMenuItems.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.description ?? "").toLowerCase().includes(q)
      );
    });

    const groups = new Map<string, MenuItem[]>();
    for (const item of filtered) {
      const list = groups.get(item.category) ?? [];
      list.push(item);
      groups.set(item.category, list);
    }
    return Array.from(groups.entries()).sort(
      (a, b) =>
        (categoryOrderMap.get(a[0]) ?? 999) -
        (categoryOrderMap.get(b[0]) ?? 999)
    );
  }, [liveMenuItems, selectedCategory, menuSearch, categoryOrderMap]);

  const cartItems = useMemo(() => {
    return liveMenuItems
      .filter((item) => (cart[item.id] ?? 0) > 0)
      .map((item) => ({
        ...item,
        quantity: cart[item.id] ?? 0,
      }));
  }, [liveMenuItems, cart]);

  const totalCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  // Persist cart, variants & add-ons in localStorage so navigating back never loses the cart
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (Object.keys(cart).length === 0) {
        window.localStorage.removeItem(cartStorageKey);
      } else {
        window.localStorage.setItem(
          cartStorageKey,
          JSON.stringify({
            cart,
            variants: variantByItem,
            addons: addonsExtraByItem,
          })
        );
      }
    } catch {
      // Ignore storage errors
    }
  }, [cart, variantByItem, addonsExtraByItem, cartStorageKey]);

  const canAddToCart = liveIsOpen || scheduleMode === "later";

  const subtotalPkr = cartItems.reduce((sum, item) => {
    const chosenVariant = variantByItem[item.id];
    let unitBase = chosenVariant?.pricePkr ?? item.pricePkr;
    if (
      Boolean(restaurant.dineInDealActive) &&
      item.category.toLowerCase().includes("pizza")
    ) {
      const vLower = (chosenVariant?.name ?? "").toLowerCase();
      if (restaurant.slug === "bella-vita-527") {
        if (vLower.includes("small")) unitBase = 450;
        else if (vLower.includes("medium")) unitBase = 750;
        else if (vLower.includes("large")) unitBase = 950;
      } else if (orderType === "dine_in" && vLower.includes("large")) {
        unitBase = 1000;
      }
    }
    return (
      sum +
      (unitBase + (addonsExtraByItem[item.id]?.extraPkr ?? 0)) * item.quantity
    );
  }, 0);
  const pricing = useMemo(
    () =>
      calculateDeliveryPricing({
        orderType: orderType === "delivery" ? "delivery" : "pickup",
        subtotalPkr,
        deliveryFeePkr: restaurant.deliveryFeePkr,
        freeDeliveryMinPkr: restaurant.freeDeliveryMinPkr,
        distancePricingEnabled: restaurant.distancePricingEnabled,
        baseDeliveryKm: restaurant.baseDeliveryKm,
        perKmFeePkr: restaurant.perKmFeePkr,
        maxDeliveryKm: restaurant.maxDeliveryKm,
        packagingFeePkr: restaurant.packagingFeePkr,
        restaurantLat: restaurant.latitude,
        restaurantLng: restaurant.longitude,
        customerLat,
        customerLng,
      }),
    [orderType, subtotalPkr, restaurant, customerLat, customerLng]
  );
  const isVillageShop = isVillageDeliveryRestaurant(restaurant.slug);
  const selectedVillage =
    isVillageShop && orderType === "delivery"
      ? findDhokAmbVillageById(selectedVillageId, restaurant.slug) ??
        villageList[0] ??
        null
      : null;
  const activeDeliveryFee =
    cartItems.length > 0
      ? selectedVillage
        ? selectedVillage.feePkr
        : pricing.finalDeliveryFeePkr
      : 0;
  const activePackagingFee =
    cartItems.length > 0 ? pricing.packagingFeePkr : 0;
  const promoDiscountPkr = appliedPromo
    ? Math.min(subtotalPkr, appliedPromo.discountPkr)
    : 0;
  const nonPizzaSubtotalPkr = cartItems.reduce((sum, item) => {
    if (item.category.toLowerCase().includes("pizza")) return sum;
    const unitBase = variantByItem[item.id]?.pricePkr ?? item.pricePkr;
    return (
      sum +
      (unitBase + (addonsExtraByItem[item.id]?.extraPkr ?? 0)) * item.quantity
    );
  }, 0);
  const autoPct = restaurant.autoDiscountPercent ?? 0;
  const autoMin = restaurant.autoDiscountMinPkr ?? 0;
  const autoEligibleSubtotal =
    restaurant.slug === "bella-vita-527" ? nonPizzaSubtotalPkr : subtotalPkr;
  const autoDiscountPkr =
    autoPct > 0 && autoEligibleSubtotal >= autoMin
      ? Math.min(
          autoEligibleSubtotal,
          Math.round((autoEligibleSubtotal * autoPct) / 100)
        )
      : 0;
  const discountPkr = Math.max(promoDiscountPkr, autoDiscountPkr);
  const usingAutoDiscount = autoDiscountPkr > 0 && autoDiscountPkr >= promoDiscountPkr;
  const totalPkr = Math.max(
    0,
    subtotalPkr + activeDeliveryFee + activePackagingFee - discountPkr
  );
  const effectiveDeliveryTimeMins = getEffectiveDeliveryTimeMins(
    restaurant.deliveryTimeMins,
    liveBusyMode,
    liveBusyExtraMins
  );

  async function handleApplyPromo() {
    setPromoError(null);
    if (!promoInput.trim()) return;
    setApplyingPromo(true);
    try {
      const res = await fetch("/api/orders/validate-promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          code: promoInput,
          subtotalPkr,
        }),
      });
      const data = (await res.json()) as {
        valid?: boolean;
        code?: string;
        discountPkr?: number;
        error?: string;
      };
      if (!res.ok || !data.valid || !data.code) {
        setAppliedPromo(null);
        setPromoError(data.error ?? "Invalid promo code.");
        return;
      }
      setAppliedPromo({
        code: data.code,
        discountPkr: data.discountPkr ?? 0,
      });
    } catch {
      setPromoError("Could not validate promo code.");
    } finally {
      setApplyingPromo(false);
    }
  }

  function hasAnyAddons(item: MenuItem): boolean {
    const c = item.addonsConfig;
    return (
      (item.variants?.length ?? 0) > 0 ||
      c.toppings.length > 0 ||
      c.veggies.length > 0 ||
      c.baseSauces.length > 0 ||
      c.frequentlyBought.length > 0
    );
  }

  function openProductModal(item: MenuItem) {
    setSelectedProduct(item);
    setModalQuantity(1);
    setSelectedAddons({});
    setSelectedVariantName(
      variantByItem[item.id]?.name ?? item.variants?.[0]?.name ?? ""
    );
  }

  function toggleModalAddon(
    groupLabel: string,
    opt: { name: string; pricePkr: number }
  ) {
    const key = `${groupLabel}:${opt.name}`;
    setSelectedAddons((prev) => {
      if (prev[key]) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return { ...prev, [key]: { name: `${groupLabel}: ${opt.name}`, pricePkr: opt.pricePkr } };
    });
  }

  function handleAddFromModal() {
    if (!selectedProduct || !canAddToCart) return;
    const chosen = Object.values(selectedAddons);
    const extraPkr = chosen.reduce((sum, o) => sum + o.pricePkr, 0);
    const summary = chosen.map((o) => o.name).join(", ");
    const addonNames = chosen.map((o) => o.name);
    const matchedVariant =
      selectedProduct.variants && selectedProduct.variants.length > 0
        ? selectedProduct.variants.find((v) => v.name === selectedVariantName) ??
          selectedProduct.variants[0]
        : null;

    setCart((prev) => ({
      ...prev,
      [selectedProduct.id]: Math.min(
        50,
        (prev[selectedProduct.id] ?? 0) + modalQuantity
      ),
    }));
    if (matchedVariant) {
      setVariantByItem((prev) => ({
        ...prev,
        [selectedProduct.id]: {
          name: matchedVariant.name,
          pricePkr: matchedVariant.pricePkr,
        },
      }));
    }
    if (summary) {
      setAddonsExtraByItem((prev) => ({
        ...prev,
        [selectedProduct.id]: { summary, extraPkr, addonNames },
      }));
    }
    if (loggedInCustomer) {
      const unitPrice =
        (matchedVariant ? matchedVariant.pricePkr : selectedProduct.pricePkr) +
        extraPkr;
      void fetch("/api/customer/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventType: "cart_add",
          restaurantName: restaurant.name,
          path: `/restaurants/${restaurant.areaSlug}/${restaurant.slug}`,
          itemName: selectedProduct.name,
          variantName: matchedVariant?.name ?? "",
          quantity: modalQuantity,
          pricePkr: unitPrice,
        }),
      }).catch(() => {});
    }
    setSelectedProduct(null);
  }

  function updateQuantity(itemId: string, delta: number) {
    if (delta > 0 && !canAddToCart) return;
    if (delta > 0 && loggedInCustomer) {
      const found = restaurant.menuItems.find((m) => m.id === itemId);
      if (found) {
        const v = variantByItem[itemId];
        void fetch("/api/customer/activity", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventType: "cart_add",
            restaurantName: restaurant.name,
            path: `/restaurants/${restaurant.areaSlug}/${restaurant.slug}`,
            itemName: found.name,
            variantName: v?.name ?? "",
            quantity: delta,
            pricePkr: v ? v.pricePkr : found.pricePkr,
          }),
        }).catch(() => {});
      }
    }
    setCart((prev) => {
      const nextQty = (prev[itemId] ?? 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[itemId];
        setAddonsExtraByItem((prevAddons) => {
          if (!prevAddons[itemId]) return prevAddons;
          const nextAddons = { ...prevAddons };
          delete nextAddons[itemId];
          return nextAddons;
        });
        setVariantByItem((prevVariants) => {
          if (!prevVariants[itemId]) return prevVariants;
          const nextVariants = { ...prevVariants };
          delete nextVariants[itemId];
          return nextVariants;
        });
        return copy;
      }
      return { ...prev, [itemId]: Math.min(50, nextQty) };
    });
  }

  function handleDetectDeliveryAddress() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      return;
    }
    hasManualAddressRef.current = false;
    setLocationSource("gps");
    setLocatingAddress(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        setCustomerLat(nextLat);
        setCustomerLng(nextLng);
        lastGeocodedCoordsRef.current = { lat: nextLat, lng: nextLng };
        try {
          const res = await fetch(
            `/api/geocode/reverse?lat=${encodeURIComponent(
              nextLat
            )}&lng=${encodeURIComponent(nextLng)}`,
            { cache: "no-store" }
          );
          if (res.ok) {
            const geo = (await res.json()) as { address?: string };
            if (geo.address) {
              setDeliveryAddress(geo.address);
            }
          }
        } catch {
          // Keep current input
        } finally {
          setLocatingAddress(false);
        }
      },
      () => {
        setLocatingAddress(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function handleCustomerLoginSuccess(customer: AuthenticatedCustomer) {
    setLoggedInCustomer(customer);
    setAuthChecked(true);
    setLoginModalOpen(false);
    setErrorMessage(null);
    setCustomerName((prev) => prev || customer.name);
    setCustomerPhone((prev) => prev || customer.phone);
    setDeliveryAddress((prev) => prev || customer.defaultAddress || "");
    setReviewName((prev) => prev || customer.name);

    // Refresh saved addresses & reviews ownership immediately after login
    fetch("/api/customer/addresses", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { addresses?: SavedCustomerAddress[] } | null) => {
        if (data?.addresses) setSavedAddresses(data.addresses);
      })
      .catch(() => {});
    fetch(`/api/reviews?slug=${encodeURIComponent(restaurant.slug)}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data: { reviews?: RestaurantReview[] }) => {
        if (data.reviews) setReviews(data.reviews);
      })
      .catch(() => {});
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    if (!loggedInCustomer) {
      setLoginModalOpen(true);
      return;
    }

    if (!liveIsOpen && scheduleMode !== "later") {
      setErrorMessage(
        getClosedBannerMessage({
          manualIsOpen: liveManualIsOpen,
          openingTime: liveOpeningTime,
          closingTime: liveClosingTime,
          lastOrderTime: restaurant.lastOrderTime,
          enforceSchedule: liveEnforceSchedule,
        })
      );
      return;
    }

    let scheduledIso: string | null = null;
    if (scheduleMode === "later") {
      if (!scheduledForInput) {
        setErrorMessage("Please pick a future date & time for your scheduled pre-order.");
        return;
      }
      const dt = new Date(scheduledForInput);
      const diff = dt.getTime() - Date.now();
      if (!Number.isFinite(dt.getTime()) || diff < 15 * 60_000 || diff > 48 * 60 * 60_000) {
        setErrorMessage("Scheduled time must be between 15 minutes and 48 hours from now.");
        return;
      }
      scheduledIso = dt.toISOString();
    }

    if (cartItems.length === 0) {
      setErrorMessage("Please add at least one item to your cart.");
      return;
    }

    if (pricing.locationRequired) {
      setErrorMessage(
        `Please turn on your live GPS location to verify you are within ${restaurant.maxDeliveryKm} km delivery radius.`
      );
      return;
    }

    if (pricing.outOfRange) {
      setErrorMessage(
        `Your location is ~${pricing.distanceKm} km away, which exceeds this restaurant's ${restaurant.maxDeliveryKm} km delivery limit.`
      );
      return;
    }

    const activePaymentMethod = hasOnlinePayment ? paymentMethod : "cod";
    if (
      activePaymentMethod !== "cod" &&
      !paymentTid.trim() &&
      !paymentProofUrl
    ) {
      setErrorMessage(
        "Please enter the Transaction ID (TID) or upload your payment screenshot."
      );
      return;
    }

    const baseAddr = deliveryAddress.trim();
    const finalAddress =
      orderType === "dine_in"
        ? `Dine-In Only (${restaurant.name})`
        : orderType === "pickup"
        ? `Self-Pickup (${restaurant.areaName})`
        : selectedVillage &&
          !baseAddr.toLowerCase().includes(selectedVillage.name.toLowerCase())
        ? `${selectedVillage.name} — ${baseAddr}`
        : baseAddr;

    const finalPhone =
      orderType === "dine_in" && customerPhone.trim().length < 7
        ? "Dine-In Guest"
        : customerPhone;

    setSubmitting(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          villageId: selectedVillage?.id ?? undefined,
          customerName,
          customerPhone: finalPhone,
          deliveryAddress: finalAddress,
          orderType,
          customerLat: orderType === "delivery" ? customerLat : null,
          customerLng: orderType === "delivery" ? customerLng : null,
          scheduledFor: scheduledIso,
          promoCode: appliedPromo?.code ?? "",
          paymentMethod: activePaymentMethod,
          paymentTid:
            activePaymentMethod !== "cod" ? paymentTid.trim() : undefined,
          paymentProofUrl:
            activePaymentMethod !== "cod" ? paymentProofUrl : undefined,
          notes: [
            orderType === "pickup" ? "[Pick-up]" : "",
            notes.trim(),
            ...cartItems
              .map((item) => {
                const extra = addonsExtraByItem[item.id]?.summary;
                return extra ? `${item.name} (${extra})` : "";
              })
              .filter(Boolean),
          ]
            .filter(Boolean)
            .join(" | "),
          items: cartItems.map((item) => ({
            menuItemId: item.id,
            quantity: item.quantity,
            selectedVariant: variantByItem[item.id]?.name ?? null,
            selectedAddons: addonsExtraByItem[item.id]?.addonNames ?? [],
          })),
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        requireLogin?: boolean;
        orderCode?: string;
        totalPkr?: number;
      };

      if (response.status === 401 || data.requireLogin) {
        setLoggedInCustomer(null);
        setLoginModalOpen(true);
        setErrorMessage(
          data.error ?? "Please log in with WhatsApp or Email to place an order."
        );
        return;
      }

      if (!response.ok || !data.orderCode) {
        setErrorMessage(data.error ?? "Could not place order.");
        return;
      }

      setConfirmedOrder({
        orderCode: data.orderCode,
        totalPkr: data.totalPkr ?? totalPkr,
        paymentMethod: activePaymentMethod,
      });
      setCart({});
      setVariantByItem({});
      setAddonsExtraByItem({});
      setAppliedPromo(null);
      setPromoInput("");
      setPaymentMethod("cod");
      setPaymentTid("");
      setPaymentProofUrl(null);
    } catch {
      setErrorMessage("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function renderCartBody(idPrefix: string) {
    return (
      <>
        {/* Delivery / Pick-up / Dine-In Toggle */}
        <div className="grid grid-cols-3 rounded-xl bg-zinc-100 p-1">
          <button
            type="button"
            disabled={!liveDeliveryEnabled}
            onClick={() => liveDeliveryEnabled && setOrderType("delivery")}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              orderType === "delivery"
                ? "bg-white text-zinc-900 shadow-xs"
                : !liveDeliveryEnabled
                ? "cursor-not-allowed text-zinc-400 line-through"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            {liveDeliveryEnabled ? "Delivery" : "Delivery Off"}
          </button>
          <button
            type="button"
            disabled={!livePickupEnabled}
            onClick={() => livePickupEnabled && setOrderType("pickup")}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              orderType === "pickup"
                ? "bg-white text-zinc-900 shadow-xs"
                : !livePickupEnabled
                ? "cursor-not-allowed text-zinc-400 line-through"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            {livePickupEnabled ? "Pick-up" : "Pick-up Off"}
          </button>
          <button
            type="button"
            onClick={() => setOrderType("dine_in")}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              orderType === "dine_in"
                ? "bg-[#E4002B] text-white shadow-xs"
                : "text-zinc-700 hover:text-[#E4002B]"
            }`}
          >
            Dine-In
          </button>
        </div>

        {orderType === "dine_in" && (
          <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] font-semibold text-amber-900">
            <strong>Dine-In Only ({restaurant.name}):</strong> No delivery address needed. Just enter your name and place your order!
          </div>
        )}

        {/* Live Free Delivery Progress Bar */}
        {orderType === "delivery" &&
          liveDeliveryEnabled &&
          restaurant.freeDeliveryMinPkr > 0 && (
            <div
              className={`mt-3 rounded-xl border p-2.5 ${
                pricing.freeDeliveryUnlocked
                  ? "border-emerald-200 bg-emerald-50/90"
                  : "border-rose-100 bg-rose-50/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                {pricing.freeDeliveryUnlocked ? (
                  <span className="text-emerald-700">
                    FREE Delivery unlocked on your order!
                  </span>
                ) : (
                  <span className="text-zinc-800">
                    Add{" "}
                    <span className="text-[#E4002B]">
                      Rs. {pricing.amountToFreeDeliveryPkr.toLocaleString()}
                    </span>{" "}
                    more for <strong className="text-emerald-700">FREE Delivery</strong>
                  </span>
                )}
                <span className="shrink-0 text-[10px] font-extrabold text-zinc-500">
                  {pricing.freeDeliveryProgressPct}%
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/90">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    pricing.freeDeliveryUnlocked
                      ? "bg-emerald-500"
                      : "bg-gradient-to-r from-[#E4002B] to-amber-500"
                  }`}
                  style={{ width: `${pricing.freeDeliveryProgressPct}%` }}
                />
              </div>
            </div>
          )}

        {/* Location Required Warning when Delivery Radius is Active and GPS is Off */}
        {pricing.locationRequired && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
            <span>
              {restaurant.maxDeliveryKm > 0
                ? `Live location is required to verify you are within this kitchen's ${restaurant.maxDeliveryKm} km delivery area.`
                : "Live GPS location is required to place a delivery order."}
            </span>
            <button
              type="button"
              onClick={handleDetectDeliveryAddress}
              disabled={locatingAddress}
              className="rounded-lg bg-[#E4002B] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#C20024] disabled:opacity-60"
            >
              {locatingAddress ? "Locating..." : "Turn On Location"}
            </button>
          </div>
        )}

        {/* Out-of-Range Warning when Distance Exceeds Max Delivery Radius */}
        {pricing.outOfRange && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
            Your GPS pin is ~{pricing.distanceKm} km away, outside this kitchen&apos;s{" "}
            {restaurant.maxDeliveryKm} km delivery limit.
            {livePickupEnabled
              ? " Switch to Self-Pickup or update your GPS pin."
              : " Please update your delivery address/GPS pin."}
          </div>
        )}

        {confirmedOrder ? (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span className="text-sm font-bold">Order Placed!</span>
            </div>
            <p className="mt-2 text-xs text-emerald-800">
              Order Code:{" "}
              <strong className="font-mono">{confirmedOrder.orderCode}</strong>
            </p>
            <p className="mt-1 text-xs text-emerald-800">
              Total (
              {confirmedOrder.paymentMethod === "easypaisa"
                ? "EasyPaisa"
                : confirmedOrder.paymentMethod === "jazzcash"
                ? "JazzCash"
                : "Cash on Delivery"}
              ):{" "}
              <strong>Rs. {confirmedOrder.totalPkr.toLocaleString()}</strong>
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <OrderStatusPushButton
                orderCode={confirmedOrder.orderCode}
                customerPhone={customerPhone}
              />
              <Link
                href={`/track?code=${encodeURIComponent(
                  confirmedOrder.orderCode
                )}&phone=${encodeURIComponent(customerPhone)}`}
                className="w-full rounded-xl bg-[#E4002B] py-2 text-center text-xs font-bold text-white transition hover:bg-[#C20024]"
              >
                Track Live Status →
              </Link>
              <button
                type="button"
                onClick={() => setConfirmedOrder(null)}
                className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
              >
                Place Another Order
              </button>
            </div>
          </div>
        ) : cartItems.length === 0 ? (
          <div className="py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-[#E4002B]">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-bold text-zinc-900">
              {restaurant.offerText ?? "Cash on Delivery available"}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {liveIsOpen
                ? "Add items from the menu to start your order."
                : `Store is currently closed (${formatStoreHours(
                    liveOpeningTime,
                    liveClosingTime
                  )}). Add to Cart is disabled until it opens.`}
            </p>
            <div className="mt-6 flex items-center justify-between border-t border-zinc-100 pt-3 text-sm font-bold text-zinc-900">
              <span>Total</span>
              <span>Rs. 0</span>
            </div>
          </div>
        ) : (
          <>
            <ul className="mt-4 max-h-56 divide-y divide-zinc-100 overflow-y-auto">
              {cartItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-zinc-800">
                      {item.quantity}x {item.name}
                      {variantByItem[item.id] && (
                        <span className="ml-1 text-xs font-bold text-[#E4002B]">
                          ({variantByItem[item.id].name})
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-zinc-500">
                      Rs.{" "}
                      {(
                        ((variantByItem[item.id]?.pricePkr ?? item.pricePkr) +
                          (addonsExtraByItem[item.id]?.extraPkr ?? 0)) *
                        item.quantity
                      ).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, -1)}
                      className="rounded-md border border-zinc-200 p-1 text-zinc-600 hover:bg-zinc-50"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={!canAddToCart}
                      onClick={() => updateQuantity(item.id, 1)}
                      className="rounded-md border border-zinc-200 p-1 text-zinc-600 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            {/* Promo Code Input */}
            <div className="mt-3 border-t border-zinc-100 pt-3">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="Promo code (e.g. SOHAWA10)"
                  className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold uppercase outline-none focus:border-[#E4002B]"
                />
                <button
                  type="button"
                  disabled={applyingPromo || !promoInput.trim()}
                  onClick={() => void handleApplyPromo()}
                  className="shrink-0 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {applyingPromo ? "..." : "Apply"}
                </button>
              </div>
              {promoError && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  {promoError}
                </p>
              )}
              {autoPct > 0 && subtotalPkr > 0 && subtotalPkr < autoMin && (
                <p className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
                  Add Rs. {(autoMin - subtotalPkr).toLocaleString()} more to unlock{" "}
                  <strong>{autoPct}% OFF</strong> automatically!
                </p>
              )}
              {usingAutoDiscount && (
                <p className="mt-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                  {autoPct}% OFF unlocked (Orders Rs. {autoMin.toLocaleString()}+): -Rs.{" "}
                  {autoDiscountPkr.toLocaleString()}
                </p>
              )}
              {appliedPromo && (
                <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold text-emerald-700">
                  <span>Code {appliedPromo.code} applied!</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedPromo(null);
                      setPromoInput("");
                    }}
                    className="text-zinc-500 hover:text-rose-600"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            <div className="mt-3 space-y-1.5 border-t border-zinc-100 pt-3 text-xs text-zinc-600">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>Rs. {subtotalPkr.toLocaleString()}</span>
              </div>
              {orderType === "delivery" && (
                <div className="flex justify-between">
                  <span>
                    Delivery Fee
                    {pricing.distanceKm !== null &&
                      (restaurant.distancePricingEnabled ||
                        restaurant.maxDeliveryKm > 0) && (
                        <span className="ml-1 text-[10px] font-semibold text-zinc-400">
                          (~{pricing.distanceKm} km)
                        </span>
                      )}
                  </span>
                  <span className="flex items-center gap-1.5">
                    {pricing.freeDeliveryUnlocked && pricing.rawDeliveryFeePkr > 0 && (
                      <span className="text-zinc-400 line-through">
                        Rs. {pricing.rawDeliveryFeePkr.toLocaleString()}
                      </span>
                    )}
                    <span
                      className={
                        activeDeliveryFee === 0 ? "font-bold text-emerald-700" : ""
                      }
                    >
                      {activeDeliveryFee > 0
                        ? `Rs. ${activeDeliveryFee.toLocaleString()}`
                        : "Free"}
                    </span>
                  </span>
                </div>
              )}
              {activePackagingFee > 0 && (
                <div className="flex justify-between">
                  <span>Packaging / Box Fee</span>
                  <span>Rs. {activePackagingFee.toLocaleString()}</span>
                </div>
              )}
              {discountPkr > 0 && (
                <div className="flex justify-between font-bold text-emerald-700">
                  <span>Promo Discount</span>
                  <span>-Rs. {discountPkr.toLocaleString()}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1 text-sm font-bold text-zinc-900">
                <span>
                  Total (
                  {hasOnlinePayment && paymentMethod === "easypaisa"
                    ? "EasyPaisa"
                    : hasOnlinePayment && paymentMethod === "jazzcash"
                    ? "JazzCash"
                    : "Cash on Delivery"}
                  )
                </span>
                <span className="text-[#E4002B]">
                  Rs. {totalPkr.toLocaleString()}
                </span>
              </div>
            </div>

            {!loggedInCustomer ? (
              <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#E4002B] shadow-2xs">
                  <Lock className="h-5 w-5" />
                </div>
                <p className="mt-2.5 text-sm font-extrabold text-zinc-900">
                  Login Required to Place Order
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                  Sign in with WhatsApp OTP or Email to place real-time orders
                  and track live delivery updates. Your cart stays saved!
                </p>
                <button
                  type="button"
                  disabled={!authChecked}
                  onClick={() => setLoginModalOpen(true)}
                  className="mt-3.5 w-full rounded-xl bg-[#E4002B] py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#C20024] disabled:opacity-50"
                >
                  {authChecked
                    ? "Login with WhatsApp / Email to Order"
                    : "Checking login status..."}
                </button>
              </div>
            ) : (
            <form onSubmit={handlePlaceOrder} className="mt-4 space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px]">
                <span className="flex items-center gap-1.5 font-bold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Ordering as {loggedInCustomer.name}</span>
                </span>
                <Link
                  href="/profile"
                  className="font-bold text-emerald-700 underline hover:text-emerald-900"
                >
                  Profile
                </Link>
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-customer-name`}
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Your Name
                </label>
                <input
                  id={`${idPrefix}-customer-name`}
                  type="text"
                  required
                  maxLength={120}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Ali Raza"
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                />
              </div>

              <div>
                  <label
                    htmlFor={`${idPrefix}-customer-phone`}
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    Mobile Number{" "}
                    {orderType === "dine_in" && (
                      <span className="font-normal text-zinc-400">(Optional)</span>
                    )}
                  </label>
                  <input
                    id={`${idPrefix}-customer-phone`}
                    type="tel"
                    required={orderType !== "dine_in"}
                    maxLength={30}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder={
                      orderType === "dine_in"
                        ? "Optional for Dine-In"
                        : "0300-1234567"
                    }
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                  />
              </div>

              {/* Schedule / Pre-Order ("Order for Later") Selector */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-800">
                    <CalendarClock className="h-3.5 w-3.5 text-[#E4002B]" />
                    <span>When do you want it?</span>
                  </span>
                  <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      disabled={!liveIsOpen}
                      onClick={() => setScheduleMode("now")}
                      className={`rounded-md px-2 py-0.5 transition ${
                        scheduleMode === "now" && liveIsOpen
                          ? "bg-[#E4002B] text-white"
                          : "text-zinc-600 disabled:opacity-40"
                      }`}
                    >
                      Now
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleMode("later");
                        if (!scheduledForInput) {
                          const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
                          const pad = (n: number) => String(n).padStart(2, "0");
                          setScheduledForInput(
                            `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
                              d.getDate()
                            )}T${pad(d.getHours())}:${pad(d.getMinutes())}`
                          );
                        }
                      }}
                      className={`rounded-md px-2 py-0.5 transition ${
                        scheduleMode === "later"
                          ? "bg-[#E4002B] text-white"
                          : "text-zinc-600"
                      }`}
                    >
                      Pre-Order
                    </button>
                  </div>
                </div>
                {scheduleMode === "later" && (
                  <div className="mt-2">
                    <input
                      type="datetime-local"
                      required
                      value={scheduledForInput}
                      onChange={(e) => setScheduledForInput(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-[#E4002B]"
                    />
                  </div>
                )}
              </div>

              {orderType === "delivery" && (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`${idPrefix}-delivery-address`}
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      Delivery Address ({restaurant.areaName})
                    </label>
                    <button
                      type="button"
                      onClick={handleDetectDeliveryAddress}
                      disabled={locatingAddress}
                      className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-[#E4002B] transition hover:bg-rose-100 disabled:opacity-60"
                    >
                      <LocateFixed
                        className={`h-3 w-3 ${locatingAddress ? "animate-spin" : ""}`}
                      />
                      <span>{locatingAddress ? "Locating..." : "Live GPS"}</span>
                    </button>
                  </div>
                  {savedAddresses.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {savedAddresses.map((sa) => (
                        <button
                          key={sa.id}
                          type="button"
                          onClick={() => {
                            setDeliveryAddress(sa.address);
                            if (
                              typeof sa.latitude === "number" &&
                              typeof sa.longitude === "number"
                            ) {
                              setLocationSource("saved");
                              setCustomerLat(sa.latitude);
                              setCustomerLng(sa.longitude);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-bold text-zinc-700 hover:border-[#E4002B] hover:bg-rose-50 hover:text-[#E4002B]"
                        >
                          <MapPin className="h-3 w-3 text-[#E4002B]" />
                          <span>{sa.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {isVillageShop && (
                    <div className="mb-3 rounded-2xl border border-zinc-200 bg-gradient-to-br from-white to-zinc-50 p-3 shadow-2xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-zinc-900">
                          <MapPin className="h-3.5 w-3.5 text-[#E4002B]" />
                          <span>Delivery Village / Gaon</span>
                        </span>
                        {selectedVillage && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                              selectedVillage.feePkr === 0
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-rose-100 text-[#E4002B]"
                            }`}
                          >
                            {selectedVillage.feePkr === 0
                              ? "FREE Delivery"
                              : `Rs. ${selectedVillage.feePkr}`}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setVillageModalOpen(true)}
                        className="mt-2 flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-left shadow-2xs transition hover:border-[#E4002B]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-zinc-900">
                            {selectedVillage?.name ?? "Select Village"}
                          </p>
                          <p className="text-[10px] font-medium text-zinc-500">
                            {selectedVillage
                              ? `${selectedVillage.distanceKm} km from ${restaurant.name} • Tap to change`
                              : "Tap to select your village"}
                          </p>
                        </div>
                        <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500" />
                      </button>
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
                        {restaurant.slug === "cheezy-bites" ? (
                          <>
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 border border-emerald-200">
                              Sohawa (0–2 km): FREE
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-zinc-700 border border-zinc-200">
                              2–4 km: Rs. 80
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-zinc-700 border border-zinc-200">
                              4–7 km: Rs. 150
                            </span>
                          </>
                        ) : restaurant.slug === "bella-vita-527" ? (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700 border border-emerald-200">
                            All Dhok Amb Villages (6 km): FREE Delivery
                          </span>
                        ) : (
                          <>
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 border border-emerald-200">
                              Dhok Amb: FREE
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-zinc-700 border border-zinc-200">
                              Nearby: Rs. 50
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-zinc-700 border border-zinc-200">
                              3.5–5 km: Rs. 150
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-zinc-700 border border-zinc-200">
                              5–6 km: Rs. 200
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                  <textarea
                    id={`${idPrefix}-delivery-address`}
                    required
                    rows={2}
                    maxLength={400}
                    value={deliveryAddress}
                    onChange={(e) => {
                      hasManualAddressRef.current = e.target.value.trim().length > 0;
                      setDeliveryAddress(e.target.value);
                    }}
                    placeholder="House / Street / Mohalla / Near landmark"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                  />
                  <p className="mt-1 text-[11px] font-medium text-zinc-500">
                    Write your exact house, street, or nearby landmark for faster delivery.
                  </p>
                  {pricing.distanceKm !== null && (
                    <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                      <MapPin className="h-3 w-3" />
                      <span>
                        {pricing.distanceKm} km from {restaurant.name} ({restaurant.areaName})
                      </span>
                    </p>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor={`${idPrefix}-order-notes`}
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Notes (Optional)
                </label>
                <input
                  id={`${idPrefix}-order-notes`}
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Less spicy, extra raita, etc."
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                />
              </div>

              {/* Payment Method Selector — ONLY shown when Super Admin + Partner enable EasyPaisa/JazzCash */}
              {hasOnlinePayment && (
                <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-zinc-800">
                    <CreditCard className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Payment Method</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("cod")}
                      className={`flex-1 rounded-lg border px-2.5 py-2 text-xs font-bold transition ${
                        paymentMethod === "cod"
                          ? "border-[#E4002B] bg-[#E4002B] text-white"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      Cash (COD)
                    </button>
                    {hasEasypaisa && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("easypaisa")}
                        className={`flex-1 rounded-lg border px-2.5 py-2 text-xs font-bold transition ${
                          paymentMethod === "easypaisa"
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-zinc-200 bg-white text-zinc-700 hover:border-emerald-300"
                        }`}
                      >
                        EasyPaisa
                      </button>
                    )}
                    {hasJazzcash && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("jazzcash")}
                        className={`flex-1 rounded-lg border px-2.5 py-2 text-xs font-bold transition ${
                          paymentMethod === "jazzcash"
                            ? "border-amber-600 bg-amber-600 text-white"
                            : "border-zinc-200 bg-white text-zinc-700 hover:border-amber-300"
                        }`}
                      >
                        JazzCash
                      </button>
                    )}
                  </div>

                  {paymentMethod !== "cod" && (() => {
                    const accNum =
                      paymentMethod === "easypaisa"
                        ? restaurant.easypaisaNumber ?? ""
                        : restaurant.jazzcashNumber ?? "";
                    const accTitle =
                      paymentMethod === "easypaisa"
                        ? restaurant.easypaisaTitle ?? ""
                        : restaurant.jazzcashTitle ?? "";
                    return (
                      <div className="space-y-2 rounded-lg border border-emerald-200 bg-white p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">
                              Send Rs. {totalPkr.toLocaleString()} to{" "}
                              {paymentMethod === "easypaisa"
                                ? "EasyPaisa"
                                : "JazzCash"}
                            </p>
                            <p className="font-mono text-sm font-extrabold text-zinc-900">
                              {accNum}
                            </p>
                            {accTitle && (
                              <p className="text-[11px] font-semibold text-zinc-600">
                                Title: {accTitle}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyAccount(accNum)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[11px] font-bold text-zinc-700 hover:bg-zinc-100"
                          >
                            <Copy className="h-3 w-3" />
                            <span>
                              {copiedAccount === accNum ? "Copied!" : "Copy"}
                            </span>
                          </button>
                        </div>

                        <input
                          type="text"
                          maxLength={80}
                          value={paymentTid}
                          onChange={(e) => setPaymentTid(e.target.value)}
                          placeholder="Transaction ID (TID) — e.g. 2418930124"
                          className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                        />

                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-emerald-300 bg-emerald-50/60 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50">
                            <UploadCloud className="h-3.5 w-3.5" />
                            <span>
                              {paymentProofUrl
                                ? "Change Screenshot"
                                : "Upload Payment Screenshot"}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) =>
                                handlePaymentProofFile(
                                  e.target.files?.[0] ?? null
                                )
                              }
                              className="hidden"
                            />
                          </label>
                          {paymentProofUrl && (
                            <button
                              type="button"
                              onClick={() => setPaymentProofUrl(null)}
                              className="text-[11px] font-bold text-rose-600 hover:underline"
                            >
                              Remove
                            </button>
                          )}
                        </div>

                        {paymentProofUrl && (
                          <div className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 p-1">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={paymentProofUrl}
                              alt="Uploaded payment proof preview"
                              className="mx-auto max-h-28 w-auto rounded object-contain"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {errorMessage && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {errorMessage}
                </p>
              )}

              {orderType === "delivery" &&
                restaurant.minOrderPkr > 0 &&
                subtotalPkr < restaurant.minOrderPkr && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                    Minimum order for delivery is Rs.{" "}
                    {restaurant.minOrderPkr.toLocaleString()} (add Rs.{" "}
                    {(restaurant.minOrderPkr - subtotalPkr).toLocaleString()}{" "}
                    more).
                  </p>
                )}

              {!liveIsOpen && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {getClosedBannerMessage({
                    manualIsOpen: liveManualIsOpen,
                    openingTime: liveOpeningTime,
                    closingTime: liveClosingTime,
                    lastOrderTime: restaurant.lastOrderTime,
                    enforceSchedule: liveEnforceSchedule,
                  })}
                </p>
              )}

              <button
                type="submit"
                disabled={
                  submitting ||
                  !canAddToCart ||
                  pricing.locationRequired ||
                  pricing.outOfRange ||
                  (orderType === "delivery" && !liveDeliveryEnabled) ||
                  (orderType === "pickup" && !livePickupEnabled) ||
                  (orderType === "delivery" &&
                    restaurant.minOrderPkr > 0 &&
                    subtotalPkr < restaurant.minOrderPkr)
                }
                className="w-full rounded-xl bg-[#E4002B] py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {!canAddToCart
                  ? "Restaurant Currently Closed"
                  : pricing.locationRequired
                  ? "Turn On Location to Order"
                  : pricing.outOfRange
                  ? `Outside ${restaurant.maxDeliveryKm} km Delivery Area`
                  : submitting
                  ? "Placing Order..."
                  : scheduleMode === "later"
                  ? `Schedule Pre-Order (${
                      hasOnlinePayment && paymentMethod === "easypaisa"
                        ? "EasyPaisa"
                        : hasOnlinePayment && paymentMethod === "jazzcash"
                        ? "JazzCash"
                        : "COD"
                    })`
                  : hasOnlinePayment && paymentMethod === "easypaisa"
                  ? "Place Order (EasyPaisa)"
                  : hasOnlinePayment && paymentMethod === "jazzcash"
                  ? "Place Order (JazzCash)"
                  : "Place Order (Cash on Delivery)"}
              </button>
            </form>
            )}
          </>
        )}
      </>
    );
  }

  const heroCoverImage =
    restaurant.bannerUrl ?? getRestaurantLogoImage(restaurant.categories);
  const heroLogoImage =
    restaurant.logoUrl ?? getRestaurantLogoImage(restaurant.categories);

  return (
    <div className="min-h-screen bg-[#FFF5EE] text-[#111111]">
      {/* Desktop Top Sticky White Navbar (Mobile uses full-bleed Hero Banner with floating buttons) */}
      <header className="sticky top-0 z-30 hidden border-b border-zinc-200/80 bg-white/95 backdrop-blur-md md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="flex shrink-0 items-center">
            <Image
              src="/khaofox-logo.png"
              alt="Khaofox"
              width={160}
              height={50}
              priority
              className="h-10 w-auto object-contain"
            />
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            {loggedInCustomer ? (
              <Link
                href="/profile"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-bold text-zinc-800 transition hover:border-rose-200 hover:bg-rose-50 hover:text-[#E4002B]"
              >
                <User className="h-3.5 w-3.5 shrink-0 text-[#E4002B]" />
                <span className="max-w-[110px] truncate">
                  {loggedInCustomer.name.split(" ")[0]}
                </span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#E4002B] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#C20024]"
              >
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>Login</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsMobileCartOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-zinc-200/80 bg-zinc-100 px-3.5 py-1.5 text-xs font-bold text-zinc-900 transition hover:bg-zinc-200 lg:pointer-events-none"
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-[#E4002B]" />
              <span className="whitespace-nowrap">
                {totalCount} {totalCount === 1 ? "item" : "items"} • Rs.{" "}
                {totalPkr.toLocaleString()}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Full-Bleed Cover Banner + Centered Overlapping Logo + Store Info (Foodpanda-style) */}
      <section className="bg-white pb-3">
        {/* Cover Banner Image + Floating Action Controls */}
        <div className="relative mx-auto max-w-6xl md:px-4 md:pt-4">
          <div className="relative h-48 w-full overflow-hidden bg-zinc-900 sm:h-56 md:h-64 md:rounded-3xl">
            <Image
              src={heroCoverImage}
              alt={`${restaurant.name} cover banner`}
              fill
              priority
              sizes="(max-width: 768px) 100vw, 1152px"
              unoptimized={Boolean(
                heroCoverImage.startsWith("data:") ||
                  heroCoverImage.startsWith("/api/media/")
              )}
              className="h-full w-full object-cover"
            />
            {/* Subtle top & bottom gradient scrims for crisp floating buttons */}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-black/10 to-black/35" />

            {/* Floating Top-Left Back Button */}
            <div className="absolute top-3.5 left-3.5 z-10 flex items-center gap-2 sm:top-4 sm:left-4">
              <Link
                href="/"
                aria-label="Back to Khaofox Home"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-zinc-900 shadow-md backdrop-blur-md transition hover:bg-white active:scale-95"
              >
                <ArrowLeft className="h-5 w-5" strokeWidth={2.4} />
              </Link>
            </div>

            {/* Floating Top-Right Actions (Login/Profile on mobile, Heart, Share, Cart) */}
            <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-2 sm:top-4 sm:right-4">
              {loggedInCustomer ? (
                <Link
                  href="/profile"
                  aria-label="My Profile"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#E4002B] shadow-md backdrop-blur-md transition hover:bg-white active:scale-95 md:hidden"
                >
                  <User className="h-4.5 w-4.5" strokeWidth={2.3} />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(true)}
                  aria-label="Login"
                  className="flex h-10 items-center gap-1 rounded-full bg-white/95 px-3 text-xs font-extrabold text-[#E4002B] shadow-md backdrop-blur-md transition hover:bg-white active:scale-95 md:hidden"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Login</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleFavoriteRestaurant}
                aria-label={isFavorite ? "Remove from favourites" : "Add to favourites"}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-zinc-800 shadow-md backdrop-blur-md transition hover:bg-white active:scale-95"
              >
                <Heart
                  className={`h-5 w-5 transition ${
                    isFavorite
                      ? "fill-[#E4002B] text-[#E4002B]"
                      : "text-zinc-800"
                  }`}
                  strokeWidth={2.2}
                />
              </button>

              <button
                type="button"
                onClick={() => void handleShareRestaurant()}
                aria-label="Share restaurant"
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-zinc-800 shadow-md backdrop-blur-md transition hover:bg-white active:scale-95"
              >
                {shareCopied ? (
                  <Check className="h-5 w-5 text-emerald-600" strokeWidth={2.5} />
                ) : (
                  <Share2 className="h-4.5 w-4.5" strokeWidth={2.2} />
                )}
              </button>

              {totalCount > 0 && (
                <button
                  type="button"
                  onClick={() => setIsMobileCartOpen(true)}
                  aria-label="Open Cart"
                  className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#E4002B] text-white shadow-md transition hover:bg-[#C20024] active:scale-95 lg:hidden"
                >
                  <ShoppingBag className="h-4.5 w-4.5" strokeWidth={2.3} />
                  <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FFB81C] px-1 text-[10px] font-extrabold text-[#111111] ring-2 ring-white">
                    {totalCount}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Centered Overlapping White-Card Logo */}
          <div className="relative z-10 -mt-10 flex justify-center sm:-mt-12">
            <div className="h-20 w-20 overflow-hidden rounded-2xl border-4 border-white bg-white p-0.5 shadow-[0_8px_24px_rgba(0,0,0,0.14)] sm:h-24 sm:w-24">
              <Image
                src={heroLogoImage}
                alt={restaurant.name}
                width={120}
                height={120}
                unoptimized={Boolean(
                  heroLogoImage.startsWith("data:") ||
                    heroLogoImage.startsWith("/api/media/")
                )}
                className="h-full w-full rounded-xl object-cover"
              />
            </div>
          </div>
        </div>

        {/* Centered Restaurant Identity + Rating + Controls */}
        <div className="mx-auto max-w-6xl px-4">
          <div className="mt-2.5 text-center">
            <h1 className="font-display text-[22px] font-extrabold leading-tight tracking-tight text-zinc-900 sm:text-3xl">
              {restaurant.name}
            </h1>

            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              {liveIsOpen ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700 ring-1 ring-emerald-200/80">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Open Now
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-extrabold text-[#E4002B] ring-1 ring-rose-200/80">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#E4002B]" />
                  Closed
                </span>
              )}

              <a
                href="#reviews-section"
                className="inline-flex items-center gap-1 rounded-full bg-amber-50/90 px-2.5 py-0.5 text-xs font-extrabold text-zinc-900 ring-1 ring-amber-200/70 transition hover:bg-amber-100/80"
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    liveReviewCount > 0
                      ? "fill-amber-400 text-amber-400"
                      : "text-amber-400"
                  }`}
                />
                <span>{liveRating.toFixed(1)}</span>
                <span className="font-semibold text-zinc-500 underline decoration-zinc-300 underline-offset-2">
                  ({liveReviewCount} {liveReviewCount === 1 ? "rating" : "ratings"})
                </span>
              </a>

              {liveBusyMode && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-800">
                  <Flame className="h-3 w-3 text-amber-600" />
                  Busy (+{liveBusyExtraMins}m)
                </span>
              )}
            </div>

            <p className="mt-1.5 inline-flex items-center justify-center gap-1 text-xs font-medium text-zinc-500">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#E4002B]" />
              <span>
                {restaurant.areaName} • {formatStoreHours(liveOpeningTime, liveClosingTime)}
              </span>
            </p>
          </div>

          {/* Delivery / Pick-up Pill Toggle + Compact Info Card */}
          <div className="mx-auto mt-4 max-w-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-full bg-zinc-100 p-1">
                <button
                  type="button"
                  disabled={!liveDeliveryEnabled}
                  onClick={() => liveDeliveryEnabled && setOrderType("delivery")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
                    orderType === "delivery"
                      ? "bg-white text-zinc-900 shadow-xs"
                      : !liveDeliveryEnabled
                      ? "cursor-not-allowed text-zinc-400 line-through"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  <Bike className="h-3.5 w-3.5 text-[#E4002B]" />
                  <span>{liveDeliveryEnabled ? "Delivery" : "Delivery Off"}</span>
                </button>
                <button
                  type="button"
                  disabled={!livePickupEnabled}
                  onClick={() => livePickupEnabled && setOrderType("pickup")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
                    orderType === "pickup"
                      ? "bg-white text-zinc-900 shadow-xs"
                      : !livePickupEnabled
                      ? "cursor-not-allowed text-zinc-400 line-through"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  <Store className="h-3.5 w-3.5 text-[#E4002B]" />
                  <span>{livePickupEnabled ? "Pick-up" : "Pick-up Off"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrderType("dine_in")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
                    orderType === "dine_in"
                      ? "bg-[#E4002B] text-white shadow-xs"
                      : "text-zinc-600 hover:text-[#E4002B]"
                  }`}
                >
                  <Utensils className="h-3.5 w-3.5" />
                  <span>Dine-In</span>
                </button>
              </div>

              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-600">
                <Clock className="h-3.5 w-3.5 text-zinc-400" />
                <span>{formatStoreHours(liveOpeningTime, liveClosingTime)}</span>
              </span>
            </div>

            {/* Separated Delivery, Deals & Radius Pills Card */}
            <div className="mt-3 rounded-2xl border border-zinc-200/90 bg-white px-4 py-3 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-extrabold text-zinc-900">
                    <Clock className="h-3 w-3 text-[#E4002B]" />
                    <span>
                      {orderType === "pickup"
                        ? `Pick-up ${effectiveDeliveryTimeMins} min`
                        : orderType === "dine_in"
                        ? "Dine-In Ready"
                        : `Delivery ${effectiveDeliveryTimeMins} min`}
                    </span>
                  </span>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                      orderType === "pickup" || restaurant.deliveryFeePkr === 0
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-rose-50 text-[#E4002B] border border-rose-200"
                    }`}
                  >
                    <Bike className="h-3 w-3" />
                    <span>
                      {orderType === "pickup"
                        ? "Zero delivery fee"
                        : !liveDeliveryEnabled
                        ? "Pickup Only"
                        : restaurant.deliveryFeePkr > 0
                        ? `Delivery Rs. ${restaurant.deliveryFeePkr}`
                        : `Free delivery in ${restaurant.areaName}`}
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-800 border border-amber-200">
                    <BadgePercent className="h-3 w-3" />
                    <span>Deals starting from Rs. 400</span>
                  </span>

                  <span className="inline-flex items-center gap-1 rounded-full bg-zinc-50 px-2.5 py-1 text-[11px] font-bold text-zinc-700 border border-zinc-200">
                    <MapPin className="h-3 w-3 text-[#E4002B]" />
                    <span>
                      Delivery up to{" "}
                      {restaurant.maxDeliveryKm > 0
                        ? restaurant.maxDeliveryKm
                        : 7}{" "}
                      km
                    </span>
                  </span>
                </div>

                {liveDeliveryEnabled && livePickupEnabled && (
                  <button
                    type="button"
                    onClick={() =>
                      setOrderType((prev) =>
                        prev === "delivery" ? "pickup" : "delivery"
                      )
                    }
                    className="shrink-0 rounded-full border border-zinc-200 px-3 py-1 text-xs font-extrabold text-zinc-800 transition hover:bg-zinc-100"
                  >
                    Change
                  </button>
                )}
              </div>

              {restaurant.minOrderPkr > 0 && (
                <p className="mt-2 text-[11px] font-semibold text-zinc-500">
                  Min. order Rs. {restaurant.minOrderPkr.toLocaleString()}
                  {orderType === "delivery" &&
                  restaurant.freeDeliveryMinPkr > 0 &&
                  liveDeliveryEnabled
                    ? ` • Free above Rs. ${restaurant.freeDeliveryMinPkr.toLocaleString()}`
                    : ""}
                </p>
              )}
            </div>

            {/* Separated 3-Day Khaofox Exclusive Dine-In Only Deal Card */}
            {restaurant.dineInDealActive && (
              <button
                type="button"
                onClick={() => setDineInModalOpen(true)}
                className="mt-3 block w-full rounded-2xl border border-amber-400/50 bg-gradient-to-r from-zinc-900 via-[#2b0913] to-[#4b0a1b] p-3.5 text-left text-white shadow-md transition hover:scale-[1.005] hover:shadow-lg"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-zinc-950">
                    Khaofox Exclusive • 3-Day Offer
                  </span>
                  {restaurant.dineInDealExpiresAt && (
                    <span className="text-[11px] font-bold text-amber-200">
                      Ends{" "}
                      {new Date(
                        restaurant.dineInDealExpiresAt
                      ).toLocaleDateString("en-PK", {
                        day: "2-digit",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                        hour12: true,
                        timeZone: "Asia/Karachi",
                      })}
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-extrabold text-white sm:text-base">
                      {restaurant.dineInDealTitle ||
                        "Dine-In Only: All Large Pizzas Rs. 1,000"}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-rose-100/90">
                      {restaurant.slug === "bella-vita-527"
                        ? "Valid on Delivery, Pick-up & Dine-In via Khaofox"
                        : "Valid on Dine-In via Khaofox only • Full payment applicable"}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#E4002B] shadow-xs">
                    <span>All Pizzas</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            )}

            <div>

              {/* Dine-In Large Pizza Picker Modal */}
              {dineInModalOpen && restaurant.dineInDealActive && (
                <div
                  className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
                  onClick={() => setDineInModalOpen(false)}
                >
                  <div
                    className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
                      <div>
                        <span className="inline-block rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-extrabold text-[#E4002B]">
                          {restaurant.slug === "bella-vita-527"
                            ? "3-DAY DEAL • DELIVERY, PICK-UP & DINE-IN"
                            : "DINE-IN ONLY • RS. 1,000"}
                        </span>
                        <h3 className="mt-1 text-base font-extrabold text-zinc-900">
                          {restaurant.slug === "bella-vita-527"
                            ? `3-Day Pizza Deal — ${restaurant.name}`
                            : `All Large Pizzas — ${restaurant.name}`}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDineInModalOpen(false)}
                        className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100"
                        aria-label="Close"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <div className="flex-1 space-y-2 overflow-y-auto p-4">
                      {restaurant.menuItems
                        .filter((m) => m.category.toLowerCase().includes("pizza"))
                        .map((pizza) => {
                          if (restaurant.slug === "bella-vita-527") {
                            const sizeRows = [
                              { label: "Small", match: "small", dealPrice: 450 },
                              { label: "Medium", match: "medium", dealPrice: 750 },
                              { label: "Large", match: "large", dealPrice: 950 },
                            ];
                            return (
                              <div
                                key={pizza.id}
                                className="rounded-2xl border border-zinc-200 p-3"
                              >
                                <p className="truncate text-sm font-bold text-zinc-900">
                                  {pizza.name}
                                </p>
                                <p className="text-[11px] font-medium text-zinc-500">
                                  {pizza.category} • Select 3-Day Deal Size
                                </p>
                                <div className="mt-2 grid grid-cols-3 gap-1.5">
                                  {sizeRows.map((sz) => {
                                    const v = pizza.variants.find((vr) =>
                                      vr.name.toLowerCase().includes(sz.match)
                                    );
                                    if (!v) return null;
                                    return (
                                      <button
                                        key={sz.label}
                                        type="button"
                                        onClick={() => {
                                          setVariantByItem((prev) => ({
                                            ...prev,
                                            [pizza.id]: {
                                              name: v.name,
                                              pricePkr: sz.dealPrice,
                                            },
                                          }));
                                          setCart((prev) => ({
                                            ...prev,
                                            [pizza.id]: Math.min(
                                              50,
                                              (prev[pizza.id] ?? 0) + 1
                                            ),
                                          }));
                                          setDineInModalOpen(false);
                                          setIsMobileCartOpen(true);
                                        }}
                                        className="rounded-xl border border-rose-200 bg-rose-50 px-2 py-2 text-center transition hover:bg-[#E4002B] hover:text-white"
                                      >
                                        <span className="block text-[10px] font-bold">
                                          {sz.label}
                                        </span>
                                        <span className="block text-xs font-extrabold">
                                          Rs. {sz.dealPrice}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          }
                          const largeVar = pizza.variants.find((v) =>
                            v.name.toLowerCase().includes("large")
                          );
                          const origPrice = largeVar?.pricePkr ?? pizza.pricePkr;
                          return (
                            <div
                              key={pizza.id}
                              className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 p-3"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-zinc-900">
                                  {pizza.name}
                                </p>
                                <p className="text-[11px] font-medium text-zinc-500">
                                  {pizza.category} • Large (Dine-In)
                                </p>
                                <div className="mt-1 flex items-center gap-2">
                                  {origPrice > 1000 && (
                                    <span className="text-xs text-zinc-400 line-through">
                                      Rs. {origPrice.toLocaleString()}
                                    </span>
                                  )}
                                  <span className="text-sm font-extrabold text-[#E4002B]">
                                    Rs. 1,000
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setOrderType("dine_in");
                                  if (largeVar) {
                                    setVariantByItem((prev) => ({
                                      ...prev,
                                      [pizza.id]: {
                                        name: largeVar.name,
                                        pricePkr: 1000,
                                      },
                                    }));
                                  }
                                  setCart((prev) => ({
                                    ...prev,
                                    [pizza.id]: Math.min(
                                      50,
                                      (prev[pizza.id] ?? 0) + 1
                                    ),
                                  }));
                                  setDineInModalOpen(false);
                                  setIsMobileCartOpen(true);
                                }}
                                className="shrink-0 rounded-xl bg-[#E4002B] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#c80025]"
                              >
                                + Add
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </div>
              )}

              {/* Live Free Delivery Progress Bar */}
              {orderType === "delivery" &&
                liveDeliveryEnabled &&
                restaurant.freeDeliveryMinPkr > 0 && (
                  <div
                    className={`mt-2.5 rounded-xl border p-2.5 ${
                      pricing.freeDeliveryUnlocked
                        ? "border-emerald-200 bg-emerald-50/90"
                        : "border-rose-100 bg-rose-50/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      {pricing.freeDeliveryUnlocked ? (
                        <span className="text-emerald-700">
                          FREE Delivery unlocked on your order!
                        </span>
                      ) : (
                        <span className="text-zinc-800">
                          Add{" "}
                          <span className="text-[#E4002B]">
                            Rs. {pricing.amountToFreeDeliveryPkr.toLocaleString()}
                          </span>{" "}
                          more for{" "}
                          <strong className="text-emerald-700">FREE Delivery</strong>
                        </span>
                      )}
                      <span className="shrink-0 text-[10px] font-extrabold text-zinc-500">
                        {pricing.freeDeliveryProgressPct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/90">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          pricing.freeDeliveryUnlocked
                            ? "bg-emerald-500"
                            : "bg-gradient-to-r from-[#E4002B] to-[#FF6A00]"
                        }`}
                        style={{ width: `${pricing.freeDeliveryProgressPct}%` }}
                      />
                    </div>
                  </div>
                )}

              {/* Location Required Warning when Delivery Radius is Active and GPS is Off */}
              {pricing.locationRequired && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs font-semibold text-amber-900">
                  <span>
                    {restaurant.maxDeliveryKm > 0
                      ? `Turn on live location to order delivery (max ${restaurant.maxDeliveryKm} km).`
                      : "Turn on live location to order delivery."}
                  </span>
                  <button
                    type="button"
                    onClick={handleDetectDeliveryAddress}
                    disabled={locatingAddress}
                    className="rounded-lg bg-[#E4002B] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#C20024] disabled:opacity-60"
                  >
                    {locatingAddress ? "Locating..." : "Turn On Location"}
                  </button>
                </div>
              )}

              {/* Out-of-Range Warning when Distance Exceeds Max Delivery Radius */}
              {pricing.outOfRange && (
                <div className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs font-semibold text-rose-700">
                  Your GPS pin is ~{pricing.distanceKm} km away, outside this
                  kitchen&apos;s {restaurant.maxDeliveryKm} km delivery limit.
                  {livePickupEnabled
                    ? " Switch to Self-Pickup or update your GPS pin."
                    : " Please update your delivery address/GPS pin."}
                </div>
              )}
            </div>

            {/* Horizontal Pink Promo / Offer Cards (Screenshot 1 Style) */}
            {(restaurant.offerText ||
              (restaurant.freeDeliveryMinPkr > 0 && liveDeliveryEnabled)) && (
              <div className="no-scrollbar -mx-4 mt-3 flex gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                {restaurant.offerText && (
                  <div className="flex min-w-[235px] shrink-0 items-start gap-2.5 rounded-2xl border border-rose-200/80 bg-[#FFF1F5] px-3.5 py-3 shadow-2xs">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E4002B] text-white">
                      <BadgePercent className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-zinc-900">
                        {restaurant.offerText}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-zinc-600">
                        Valid on Cash on Delivery in {restaurant.areaName}.
                      </p>
                    </div>
                  </div>
                )}

                {restaurant.freeDeliveryMinPkr > 0 && liveDeliveryEnabled && (
                  <div className="flex min-w-[225px] shrink-0 items-start gap-2.5 rounded-2xl border border-zinc-200 bg-white px-3.5 py-3 shadow-2xs">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                      <Bike className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-zinc-900">
                        Free Delivery
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-zinc-600">
                        Auto-applied on orders Rs.{" "}
                        {restaurant.freeDeliveryMinPkr.toLocaleString()}+
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Real-Time Store Closed Alert Banner */}
          {!liveIsOpen && (
            <div className="mx-auto mt-4 flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-800">
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#E4002B]" />
                <div>
                  <p className="text-xs font-extrabold text-[#E4002B] sm:text-sm">
                    {restaurant.name} is Currently Closed
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-rose-700 sm:text-xs">
                    {getClosedBannerMessage({
                      manualIsOpen: liveManualIsOpen,
                      openingTime: liveOpeningTime,
                      closingTime: liveClosingTime,
                      lastOrderTime: restaurant.lastOrderTime,
                      enforceSchedule: liveEnforceSchedule,
                    })}{" "}
                    {scheduleMode === "later"
                      ? "Pre-Order Mode is ON — add items and choose your preferred future time!"
                      : "Want food later? Switch to Schedule Pre-Order!"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = scheduleMode === "later" ? "now" : "later";
                  setScheduleMode(next);
                  if (next === "later" && !scheduledForInput) {
                    const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
                    const pad = (n: number) => String(n).padStart(2, "0");
                    setScheduledForInput(
                      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
                        d.getDate()
                      )}T${pad(d.getHours())}:${pad(d.getMinutes())}`
                    );
                  }
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#E4002B] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#C20024]"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>
                  {scheduleMode === "later"
                    ? "Pre-Order Active ✓"
                    : "Pre-Order for Later"}
                </span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Sticky Pill Search Menu Bar + Category Strip (Screenshot 1 Style) */}
      <div className="sticky top-0 z-20 border-y border-zinc-200/80 bg-white/95 backdrop-blur-md md:top-[64px]">
        <div className="mx-auto flex max-w-6xl flex-col gap-2.5 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-3 sm:py-3">
          <div className="relative w-full shrink-0 sm:w-72 md:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="search"
              value={menuSearch}
              onChange={(e) => setMenuSearch(e.target.value)}
              placeholder="Search menu"
              maxLength={60}
              className="w-full rounded-full border border-transparent bg-zinc-100 py-2.5 pr-4 pl-10 text-sm font-medium text-zinc-900 placeholder:text-zinc-500 outline-none transition focus:border-[#E4002B]/40 focus:bg-white focus:ring-2 focus:ring-[#E4002B]/15"
            />
          </div>

          <div className="relative flex min-w-0 flex-1 items-center gap-2">
            <div
              ref={categoryStripRef}
              onWheel={(e) => {
                if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && categoryStripRef.current) {
                  categoryStripRef.current.scrollLeft += e.deltaY;
                }
              }}
              className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto scroll-smooth"
            >
              <button
                type="button"
                onClick={() => setSelectedCategory("All")}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition-all sm:text-[13px] ${
                  selectedCategory === "All"
                    ? "border-transparent bg-gradient-to-r from-[#E4002B] to-[#FF6A00] text-white shadow-sm"
                    : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50"
                }`}
              >
                All ({liveMenuItems.length})
              </button>

              {topFeaturedCategories.map((cat) => {
                const active = selectedCategory === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all sm:text-[13px] ${
                      active
                        ? "border-zinc-900 bg-zinc-900 text-white shadow-sm"
                        : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50"
                    }`}
                  >
                    {cat.name} ({cat.count})
                  </button>
                );
              })}
            </div>

            {categoryCounts.length > 3 && (
              <button
                type="button"
                onClick={() => setIsCategoryDrawerOpen(true)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold transition-all sm:px-3.5 sm:text-[13px] ${
                  selectedCategory !== "All" &&
                  !categoryCounts.slice(0, 3).some((c) => c.name === selectedCategory)
                    ? "border-transparent bg-gradient-to-r from-[#E4002B] to-[#FF6A00] text-white shadow-sm"
                    : "border-rose-200 bg-rose-50/90 text-[#E4002B] shadow-2xs hover:border-[#E4002B]/50 hover:bg-rose-100"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                <span>Filter ({categoryCounts.length})</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content: All Menu Sections (Left) + Cart Box (Right) */}
      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-5 pb-24 lg:grid-cols-12 lg:py-8 lg:pb-8">
        {/* Left: Grouped Menu Items */}
        <section className="min-w-0 space-y-6 sm:space-y-8 lg:col-span-8">
          {groupedMenu.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 p-8 text-center text-sm text-zinc-500">
              No menu items match your search.
            </div>
          ) : (
            groupedMenu.map(([categoryName, items]) => (
              <div key={categoryName}>
                <h2 className="text-lg font-extrabold tracking-tight text-zinc-900 sm:text-xl">
                  {categoryName}
                </h2>

                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:mt-4 sm:gap-4">
                  {items.map((item) => {
                    const qty = cart[item.id] ?? 0;
                    return (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => openProductModal(item)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openProductModal(item);
                          }
                        }}
                        className="flex cursor-pointer flex-col-reverse justify-between gap-2.5 rounded-2xl border border-zinc-200 bg-white p-2.5 transition hover:border-rose-200 hover:shadow-xs sm:flex-row sm:gap-3 sm:p-4"
                      >
                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div>
                            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                              <h3 className="line-clamp-2 text-xs font-bold text-zinc-900 sm:text-base">
                                {item.name}
                              </h3>
                              {item.isPopular && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-[9px] font-extrabold text-[#E4002B] sm:px-2 sm:text-[10px]">
                                  <Flame className="h-2.5 w-2.5" />
                                  Popular
                                </span>
                              )}
                              {item.isDeal && (
                                <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 sm:px-2 sm:text-[10px]">
                                  Deal
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              {item.originalPricePkr &&
                                item.originalPricePkr > item.pricePkr &&
                                !(item.variants && item.variants.length > 0) && (
                                  <span className="text-[11px] font-medium text-zinc-400 line-through">
                                    Rs. {item.originalPricePkr.toLocaleString()}
                                  </span>
                                )}
                              <p className="text-xs font-bold text-[#E4002B] sm:text-sm sm:font-semibold sm:text-zinc-800">
                                from Rs.{" "}
                                {(item.variants && item.variants.length > 0
                                  ? Math.min(...item.variants.map((v) => v.pricePkr))
                                  : item.pricePkr
                                ).toLocaleString()}
                              </p>
                              {item.originalPricePkr &&
                                item.originalPricePkr > item.pricePkr &&
                                !(item.variants && item.variants.length > 0) && (
                                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-700">
                                    10% OFF
                                  </span>
                                )}
                            </div>
                            {item.description && (
                              <p className="mt-1 line-clamp-1 text-[11px] leading-relaxed text-zinc-500 sm:mt-1.5 sm:line-clamp-2 sm:text-xs">
                                {item.description}
                              </p>
                            )}
                            {hasAnyAddons(item) && (
                              <p className="mt-1 text-[10px] font-semibold text-[#E4002B] sm:mt-1.5 sm:text-[11px]">
                                {item.variants && item.variants.length > 0
                                  ? `${item.variants.length} Sizes available`
                                  : "Customizable options"}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Top on mobile / Right on desktop: Item Photo + Floating + / Qty Button */}
                        <div className="relative h-28 w-full shrink-0 overflow-hidden rounded-xl bg-[#F7F7F7] sm:h-24 sm:w-24">
                          <Image
                            src={item.imageUrl ?? getCategoryImage(item.category, item.name, item.isDeal)}
                            alt={item.name}
                            width={120}
                            height={120}
                            unoptimized
                            className="h-full w-full object-cover"
                          />

                          {qty === 0 ? (
                            <button
                              type="button"
                              disabled={!canAddToCart}
                              aria-label={
                                canAddToCart
                                  ? `Add ${item.name}`
                                  : `${item.name} unavailable while restaurant is closed`
                              }
                              title={
                                canAddToCart
                                  ? `Add ${item.name} to cart`
                                  : "Restaurant is closed — enable Pre-Order to schedule"
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!canAddToCart) return;
                                if (hasAnyAddons(item)) {
                                  openProductModal(item);
                                } else {
                                  updateQuantity(item.id, 1);
                                }
                              }}
                              className={`absolute right-1.5 bottom-1.5 flex h-8 w-8 items-center justify-center rounded-full border shadow-sm transition ${
                                canAddToCart
                                  ? "border-zinc-200 bg-white text-zinc-800 hover:border-[#E4002B] hover:text-[#E4002B]"
                                  : "cursor-not-allowed border-zinc-200 bg-zinc-100 text-zinc-400 opacity-75"
                              }`}
                            >
                              <Plus className="h-4 w-4" strokeWidth={2.5} />
                            </button>
                          ) : (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={`absolute right-1.5 bottom-1.5 flex items-center gap-1 rounded-full px-1.5 py-1 text-white shadow-sm ${
                                canAddToCart ? "bg-[#E4002B]" : "bg-zinc-500"
                              }`}
                            >
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => updateQuantity(item.id, -1)}
                                className="rounded-full p-0.5 hover:bg-white/20"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-4 text-center text-xs font-bold">
                                {qty}
                              </span>
                              <button
                                type="button"
                                disabled={!canAddToCart}
                                aria-label="Increase quantity"
                                onClick={() => updateQuantity(item.id, 1)}
                                className="rounded-full p-0.5 hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}

          {/* Customer Ratings & Reviews (Horizontal Card Strip) */}
          <div id="reviews-section" className="scroll-mt-24 border-t border-zinc-200 pt-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold tracking-tight text-zinc-900 sm:text-2xl">
                What customers say
              </h2>
              <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setShowReviewForm((prev) => !prev)}
                  className="whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-[#E4002B] transition hover:bg-rose-100"
                >
                  {showReviewForm ? "Close form" : "+ Write review"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllReviewsModal(true)}
                  className="whitespace-nowrap text-xs font-bold text-zinc-900 hover:text-[#E4002B] sm:text-sm"
                >
                  See all
                </button>
              </div>
            </div>

            {showReviewForm && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setReviewNotice(null);
                  if (!loggedInCustomer) {
                    setLoginModalOpen(true);
                    setReviewNotice("Please log in to post a review.");
                    return;
                  }
                  setSubmittingReview(true);
                  try {
                    const res = await fetch("/api/reviews", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        restaurantSlug: restaurant.slug,
                        customerName: reviewName,
                        rating: reviewRating,
                        comment: reviewComment,
                      }),
                    });
                    const data = (await res.json()) as {
                      review?: RestaurantReview;
                      newRating?: number;
                      reviewCount?: number;
                      requireLogin?: boolean;
                      error?: string;
                    };
                    if (res.status === 401 || data.requireLogin) {
                      setLoggedInCustomer(null);
                      setLoginModalOpen(true);
                      setReviewNotice(
                        data.error ?? "Please log in to write a review."
                      );
                      return;
                    }
                    if (res.ok && data.review) {
                      setReviews((prev) => [
                        data.review as RestaurantReview,
                        ...prev,
                      ]);
                      if (typeof data.newRating === "number") {
                        setLiveRating(data.newRating);
                      }
                      if (typeof data.reviewCount === "number") {
                        setLiveReviewCount(data.reviewCount);
                      } else {
                        setLiveReviewCount((c) => c + 1);
                      }
                      setReviewComment("");
                      setReviewNotice("Thank you for your review!");
                    } else {
                      setReviewNotice(data.error ?? "Could not submit review.");
                    }
                  } catch {
                    setReviewNotice("Network error. Please try again.");
                  } finally {
                    setSubmittingReview(false);
                  }
                }}
                className="mt-4 space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4"
              >
                <p className="text-xs font-bold text-zinc-800">
                  Rate your experience
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        aria-label={`Rate ${star} stars`}
                        className="p-0.5 transition hover:scale-110"
                      >
                        <Star
                          className={`h-5 w-5 ${
                            star <= reviewRating
                              ? "fill-amber-400 text-amber-400"
                              : "text-zinc-300"
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={reviewName}
                    onChange={(e) => setReviewName(e.target.value)}
                    placeholder="Your name"
                    className="flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#E4002B]"
                  />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    maxLength={400}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Write a short review (optional)..."
                    className="flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#E4002B]"
                  />
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="shrink-0 rounded-xl bg-[#E4002B] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
                  >
                    {submittingReview ? "Posting..." : "Post Review"}
                  </button>
                </div>
                {reviewNotice && (
                  <p className="text-xs font-semibold text-emerald-700">
                    {reviewNotice}
                  </p>
                )}
              </form>
            )}

            {/* Summary Card + Horizontal Review Cards */}
            <div className="relative mt-4 flex flex-col items-stretch gap-3 sm:flex-row">
              {/* Summary Card: horizontal bar on mobile, square card on sm+ */}
              <div className="flex w-full shrink-0 items-center justify-between rounded-xl border border-zinc-200 bg-white px-4 py-3 sm:w-[175px] sm:flex-col sm:justify-center sm:py-5 sm:text-center">
                <div className="flex items-center gap-2.5 sm:flex-col sm:gap-0">
                  <p className="text-xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl">
                    {liveRating.toFixed(1)} / 5
                  </p>
                  <div className="flex items-center justify-center gap-0.5 sm:mt-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-4 w-4 ${
                          star <= Math.round(liveRating)
                            ? "fill-amber-400 text-amber-400"
                            : "text-zinc-300"
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs font-medium text-zinc-500 sm:mt-1.5">
                  {liveReviewCount} {liveReviewCount === 1 ? "review" : "reviews"}
                </p>
              </div>

              {/* Scrollable Review Cards */}
              <div
                ref={reviewsScrollRef}
                className="no-scrollbar flex min-w-0 flex-1 gap-3 overflow-x-auto pb-1 scroll-smooth"
              >
                {reviews.length === 0 ? (
                  <div className="flex min-w-[240px] flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 p-5 text-center">
                    <p className="text-xs font-semibold text-zinc-600">
                      No reviews yet for {restaurant.name}.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowReviewForm(true)}
                      className="mt-2 rounded-lg bg-[#E4002B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#C20024]"
                    >
                      Be the first to review
                    </button>
                  </div>
                ) : (
                  reviews.map((rv) => (
                    <article
                      key={rv.id}
                      className="flex w-[82vw] max-w-[290px] shrink-0 flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4 sm:w-[280px]"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`h-3.5 w-3.5 ${
                                  star <= rv.rating
                                    ? "fill-amber-400 text-amber-400"
                                    : "text-zinc-300"
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] font-medium text-zinc-400">
                            • {formatRelativeReviewDate(rv.createdAt)}
                          </span>
                        </div>

                        <p className="mt-2.5 line-clamp-3 text-xs font-medium leading-relaxed text-zinc-800 sm:text-[13px]">
                          {rv.comment || `Rated ${rv.rating} out of 5 stars.`}
                        </p>

                        {rv.partnerReply && (
                          <div className="mt-2.5 rounded-lg border border-rose-100 bg-rose-50/70 p-2">
                            <p className="text-[10px] font-extrabold text-[#E4002B]">
                              Reply from {restaurant.name}
                            </p>
                            <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-zinc-700">
                              {rv.partnerReply}
                            </p>
                          </div>
                        )}

                        {rv.customerReply && (
                          <div className="mt-1.5 rounded-lg border border-zinc-200 bg-zinc-50 p-2">
                            <p className="text-[10px] font-extrabold text-zinc-700">
                              {rv.customerName} replied
                            </p>
                            <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-zinc-600">
                              {rv.customerReply}
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-xs font-bold text-zinc-700">
                            {rv.customerName}
                          </span>
                          {rv.rating >= 5 && (
                            <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-[#E4002B]">
                              Top Reviewer
                            </span>
                          )}
                        </div>
                        {rv.isMine && rv.partnerReply && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowAllReviewsModal(true);
                              setReplyingReviewId(rv.id);
                              setCustomerReplyDraft(rv.customerReply ?? "");
                            }}
                            className="shrink-0 text-[11px] font-bold text-[#E4002B] hover:underline"
                          >
                            {rv.customerReply ? "Edit Reply" : "Reply"}
                          </button>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>

              {reviews.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    reviewsScrollRef.current?.scrollBy({
                      left: 290,
                      behavior: "smooth",
                    })
                  }
                  aria-label="Scroll reviews right"
                  className="absolute top-1/2 right-1 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-md transition hover:bg-zinc-50 sm:flex"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* See All Reviews Modal */}
          {showAllReviewsModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl">
                <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
                  <div>
                    <h3 className="text-base font-extrabold text-zinc-900">
                      What customers say
                    </h3>
                    <p className="text-xs text-zinc-500">
                      {liveRating.toFixed(1)} / 5 • {reviews.length}{" "}
                      {reviews.length === 1 ? "rating" : "ratings"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAllReviewsModal(false)}
                    aria-label="Close reviews modal"
                    className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-5">
                  {customerReplyError && (
                    <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                      {customerReplyError}
                    </p>
                  )}
                  {reviews.length === 0 ? (
                    <p className="py-8 text-center text-sm text-zinc-500">
                      No reviews yet.
                    </p>
                  ) : (
                    reviews.map((rv) => (
                      <div
                        key={`modal-${rv.id}`}
                        className="rounded-xl border border-zinc-200 bg-white p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`h-3.5 w-3.5 ${
                                  star <= rv.rating
                                    ? "fill-amber-400 text-amber-400"
                                    : "text-zinc-300"
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] text-zinc-400">
                            {formatRelativeReviewDate(rv.createdAt)}
                          </span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-zinc-700 sm:text-sm">
                          {rv.comment || `Rated ${rv.rating} out of 5 stars.`}
                        </p>
                        {rv.partnerReply && (
                          <div className="mt-2.5 rounded-xl border border-rose-100 bg-rose-50/70 p-3">
                            <p className="text-[11px] font-extrabold text-[#E4002B]">
                              Reply from {restaurant.name}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-zinc-700">
                              {rv.partnerReply}
                            </p>
                          </div>
                        )}
                        {rv.customerReply && replyingReviewId !== rv.id && (
                          <div className="mt-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                            <p className="text-[11px] font-extrabold text-zinc-700">
                              {rv.customerName} replied
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                              {rv.customerReply}
                            </p>
                          </div>
                        )}
                        {replyingReviewId === rv.id && (
                          <div className="mt-2.5 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                            <textarea
                              rows={2}
                              maxLength={400}
                              value={customerReplyDraft}
                              onChange={(e) =>
                                setCustomerReplyDraft(e.target.value)
                              }
                              placeholder={`Write your reply to ${restaurant.name}...`}
                              className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#E4002B]"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingReviewId(null);
                                  setCustomerReplyDraft("");
                                }}
                                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-600 hover:bg-zinc-100"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={
                                  savingCustomerReply ||
                                  customerReplyDraft.trim().length === 0
                                }
                                onClick={() =>
                                  void handleSaveCustomerReviewReply(rv.id)
                                }
                                className="rounded-lg bg-[#E4002B] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#C20024] disabled:opacity-50"
                              >
                                {savingCustomerReply ? "Sending..." : "Send Reply"}
                              </button>
                            </div>
                          </div>
                        )}
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-zinc-900">
                              {rv.customerName}
                            </span>
                            {rv.rating >= 5 && (
                              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-[#E4002B]">
                                Top Reviewer
                              </span>
                            )}
                          </div>
                          {rv.isMine &&
                            rv.partnerReply &&
                            replyingReviewId !== rv.id && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingReviewId(rv.id);
                                  setCustomerReplyDraft(rv.customerReply ?? "");
                                }}
                                className="text-[11px] font-bold text-[#E4002B] hover:underline"
                              >
                                {rv.customerReply
                                  ? "Edit Your Reply"
                                  : "Reply Back"}
                              </button>
                            )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right: Sticky Cart & Delivery/Pick-up Box (Desktop) */}
        <aside className="hidden lg:block lg:col-span-4">
          <div className="sticky top-[130px] rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
            {renderCartBody("desktop")}
          </div>
        </aside>
      </main>

      {/* Searchable Village / Gaon Picker Modal */}
      {villageModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => setVillageModalOpen(false)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
              <div>
                <h3 className="text-base font-extrabold text-zinc-900">
                  Select Your Village / Gaon
                </h3>
                <p className="text-[11px] font-medium text-zinc-500">
                  {restaurant.areaName} 7 km radius delivery zones
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVillageModalOpen(false)}
                className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="border-b border-zinc-100 px-4 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  value={villageSearch}
                  onChange={(e) => setVillageSearch(e.target.value)}
                  placeholder="Search village name (e.g. Dhok Amb, Shah Safeer)..."
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#E4002B] focus:bg-white"
                />
              </div>
            </div>
            <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
              {villageList
                .filter((v) =>
                  !villageSearch.trim()
                    ? true
                    : v.name
                        .toLowerCase()
                        .includes(villageSearch.trim().toLowerCase())
                )
                .map((v) => {
                const isSelected = selectedVillageId === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      manualVillageRef.current = true;
                      setSelectedVillageId(v.id);
                      setVillageModalOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition ${
                      isSelected
                        ? "border-[#E4002B] bg-rose-50/70"
                        : "border-zinc-200 bg-white hover:bg-zinc-50"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold text-zinc-900">{v.name}</p>
                      <p className="text-[11px] font-medium text-zinc-500">
                        {v.distanceKm} km from {restaurant.name}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                        v.feePkr === 0
                          ? "bg-emerald-100 text-emerald-700"
                          : v.feePkr <= 50
                          ? "bg-blue-100 text-blue-700"
                          : v.feePkr <= 150
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-[#E4002B]"
                      }`}
                    >
                      {v.feePkr === 0 ? "FREE" : `Rs. ${v.feePkr}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom Cart Bar */}
      {(totalCount > 0 || confirmedOrder !== null) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 px-4 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setIsMobileCartOpen(true)}
            className="flex w-full items-center justify-between rounded-xl bg-[#E4002B] px-4 py-3 text-white shadow-sm transition hover:bg-[#C20024]"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-white/20 px-1.5 text-xs font-extrabold">
                {confirmedOrder ? "✓" : totalCount}
              </span>
              <span className="text-sm font-bold">
                {confirmedOrder
                  ? "Order Confirmed • View Details"
                  : `View Cart • ${totalCount} ${totalCount === 1 ? "item" : "items"}`}
              </span>
            </div>
            <span className="text-sm font-extrabold">
              Rs.{" "}
              {(confirmedOrder
                ? confirmedOrder.totalPkr
                : totalPkr
              ).toLocaleString()}
            </span>
          </button>
        </div>
      )}

      {/* Category Filter Slider Drawer (5px border radius) */}
      <div
        aria-hidden={!isCategoryDrawerOpen}
        inert={!isCategoryDrawerOpen}
        className={`fixed inset-0 z-50 flex justify-end transition-opacity duration-200 ${
          isCategoryDrawerOpen
            ? "pointer-events-auto bg-black/50 opacity-100"
            : "pointer-events-none bg-black/0 opacity-0"
        }`}
        onClick={() => setIsCategoryDrawerOpen(false)}
      >
        <div
          className={`flex h-full w-[88vw] max-w-sm flex-col rounded-l-[5px] bg-white shadow-2xl transition-transform duration-300 ease-out ${
            isCategoryDrawerOpen ? "translate-x-0" : "translate-x-full"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3.5">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold text-zinc-900">
                <SlidersHorizontal className="h-4 w-4 text-[#E4002B]" />
                Menu Categories
              </h2>
              <p className="mt-0.5 text-[11px] font-medium text-zinc-500">
                {categoryCounts.length} categories • {liveMenuItems.length} items
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsCategoryDrawerOpen(false)}
              aria-label="Close categories slider"
              className="flex h-8 w-8 items-center justify-center rounded-[5px] border border-zinc-200 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-4">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("All");
                setIsCategoryDrawerOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-[5px] border px-3.5 py-2.5 text-left text-xs font-extrabold transition ${
                selectedCategory === "All"
                  ? "border-zinc-900 bg-zinc-900 text-white"
                  : "border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-zinc-300 hover:bg-zinc-100"
              }`}
            >
              <span>All Menu Items</span>
              <span
                className={`rounded-[5px] px-2 py-0.5 text-[11px] font-bold ${
                  selectedCategory === "All"
                    ? "bg-white/15 text-white"
                    : "bg-white text-zinc-600"
                }`}
              >
                {liveMenuItems.length}
              </span>
            </button>

            {/* Main Menu Categories */}
            {categoryCounts.some((c) => !c.isDeal) && (
              <div>
                <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-zinc-400">
                  Popular &amp; Main Menu
                </p>
                <div className="space-y-1.5">
                  {categoryCounts
                    .filter((c) => !c.isDeal)
                    .map((cat, idx) => {
                      const active = selectedCategory === cat.name;
                      return (
                        <button
                          key={cat.name}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat.name);
                            setIsCategoryDrawerOpen(false);
                          }}
                          className={`flex w-full items-center gap-3 rounded-[5px] border p-2 text-left transition ${
                            active
                              ? "border-[#E4002B] bg-rose-50/80 text-[#E4002B]"
                              : "border-zinc-200/80 bg-white text-zinc-800 hover:border-rose-200 hover:bg-rose-50/30"
                          }`}
                        >
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-[5px] bg-zinc-100">
                            <Image
                              src={cat.previewImage}
                              alt={cat.name}
                              width={40}
                              height={40}
                              unoptimized
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-extrabold">
                                {cat.name}
                              </span>
                              {idx < 3 && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[5px] bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800">
                                  <Flame className="h-2.5 w-2.5" />
                                  Top
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-medium text-zinc-500">
                              {cat.count} {cat.count === 1 ? "item" : "items"}
                            </p>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Deals & Combos */}
            {categoryCounts.some((c) => c.isDeal) && (
              <div>
                <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-[#E4002B]">
                  Deals &amp; Combos
                </p>
                <div className="space-y-1.5">
                  {categoryCounts
                    .filter((c) => c.isDeal)
                    .map((cat) => {
                      const active = selectedCategory === cat.name;
                      return (
                        <button
                          key={cat.name}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat.name);
                            setIsCategoryDrawerOpen(false);
                          }}
                          className={`flex w-full items-center gap-3 rounded-[5px] border p-2 text-left transition ${
                            active
                              ? "border-[#E4002B] bg-rose-50/80 text-[#E4002B]"
                              : "border-zinc-200/80 bg-white text-zinc-800 hover:border-rose-200 hover:bg-rose-50/30"
                          }`}
                        >
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-[5px] bg-zinc-100">
                            <Image
                              src={cat.previewImage}
                              alt={cat.name}
                              width={40}
                              height={40}
                              unoptimized
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-extrabold">
                                {cat.name}
                              </span>
                              <span className="shrink-0 rounded-[5px] bg-rose-100 px-1.5 py-0.5 text-[9px] font-extrabold text-[#E4002B]">
                                Deal
                              </span>
                            </div>
                            <p className="text-[11px] font-medium text-zinc-500">
                              {cat.count} {cat.count === 1 ? "deal" : "deals"}
                            </p>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Slider Cart Drawer */}
      <div
        aria-hidden={!isMobileCartOpen}
        inert={!isMobileCartOpen}
        className={`fixed inset-0 z-50 flex justify-end transition-opacity duration-200 lg:hidden ${
          isMobileCartOpen
            ? "pointer-events-auto bg-black/50 opacity-100"
            : "pointer-events-none bg-black/0 opacity-0"
        }`}
        onClick={() => setIsMobileCartOpen(false)}
      >
        <div
          className={`flex h-full w-[92vw] max-w-md flex-col bg-white shadow-2xl transition-transform duration-300 ease-out ${
            isMobileCartOpen ? "translate-x-0" : "translate-x-full"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-[#E4002B]" />
              <h2 className="text-base font-extrabold text-zinc-900">
                Your Cart
              </h2>
              {totalCount > 0 && (
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-bold text-[#E4002B]">
                  {totalCount} {totalCount === 1 ? "item" : "items"}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsMobileCartOpen(false)}
              aria-label="Close cart"
              className="rounded-full p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {renderCartBody("mobile")}
          </div>
        </div>
      </div>

      {/* Product Bottom-Sheet Popup */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Drag Handle */}
            <div className="flex justify-center pt-2.5 sm:hidden">
              <div className="h-1 w-10 rounded-full bg-zinc-300" />
            </div>

            {/* Product Banner */}
            <div className="relative mt-2 h-44 w-full shrink-0 bg-zinc-100 sm:mt-0 sm:h-52">
              <Image
                src={
                  selectedProduct.imageUrl ??
                  getCategoryImage(
                    selectedProduct.category,
                    selectedProduct.name,
                    selectedProduct.isDeal
                  )
                }
                alt={selectedProduct.name}
                fill
                unoptimized
                priority
                className="object-cover"
              />
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label="Close product popup"
                className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-zinc-700 shadow-md hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Details & Options */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#E4002B]">
                    {selectedProduct.category}
                  </span>
                  {selectedProduct.isDeal && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      Deal
                    </span>
                  )}
                </div>
                <h3 className="mt-1 text-lg font-extrabold text-zinc-900">
                  {selectedProduct.name}
                </h3>
                <p className="mt-0.5 text-base font-bold text-zinc-800">
                  Rs. {selectedProduct.pricePkr.toLocaleString()}
                </p>
                {selectedProduct.description && (
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                    {selectedProduct.description}
                  </p>
                )}
              </div>

              {/* Required Size / Variant Selector */}
              {selectedProduct.variants && selectedProduct.variants.length > 0 && (
                <div className="space-y-2 border-t border-zinc-100 pt-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-zinc-900">
                      Choose Size / Variant
                    </h4>
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-[#E4002B]">
                      Required
                    </span>
                  </div>
                  <div className="space-y-2">
                    {selectedProduct.variants.map((variant) => {
                      const active = selectedVariantName === variant.name;
                      return (
                        <label
                          key={variant.name}
                          className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs transition ${
                            active
                              ? "border-[#E4002B] bg-rose-50/70"
                              : "border-zinc-200 hover:bg-zinc-50"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 font-bold text-zinc-900">
                            <input
                              type="radio"
                              name="product-variant"
                              checked={active}
                              onChange={() => setSelectedVariantName(variant.name)}
                              className="h-4 w-4 accent-[#E4002B]"
                            />
                            <span>{variant.name}</span>
                          </span>
                          <span className="font-extrabold text-zinc-800">
                            Rs. {variant.pricePkr.toLocaleString()}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {(
                [
                  {
                    label: "Base Sauce",
                    items: selectedProduct.addonsConfig.baseSauces,
                  },
                  {
                    label: "Veggies",
                    items: selectedProduct.addonsConfig.veggies,
                  },
                  {
                    label: "Topping",
                    items: selectedProduct.addonsConfig.toppings,
                  },
                  {
                    label: "Frequently Bought Together",
                    items: selectedProduct.addonsConfig.frequentlyBought,
                  },
                ] as const
              )
                .filter((g) => g.items.length > 0)
                .map((group) => (
                  <div
                    key={group.label}
                    className="space-y-2 border-t border-zinc-100 pt-4"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-zinc-900">
                        {group.label}
                      </h4>
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-500">
                        Optional
                      </span>
                    </div>
                    <div className="space-y-2">
                      {group.items.map((opt) => {
                        const key = `${group.label}:${opt.name}`;
                        const checked = Boolean(selectedAddons[key]);
  return (
                          <label
                            key={key}
                            className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs transition ${
                              checked
                                ? "border-[#E4002B] bg-rose-50/50"
                                : "border-zinc-200 hover:bg-zinc-50"
                            }`}
                          >
                            <span className="flex items-center gap-2.5 font-semibold text-zinc-800">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  toggleModalAddon(group.label, opt)
                                }
                                className="h-4 w-4 rounded border-zinc-300 text-[#E4002B] focus:ring-[#E4002B]"
                              />
                              <span>{opt.name}</span>
                            </span>
                            <span className="font-bold text-zinc-600">
                              {opt.pricePkr > 0
                                ? `+Rs. ${opt.pricePkr}`
                                : "Free"}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>

            {/* Bottom Sticky Action Bar */}
            <div className="flex items-center gap-3 border-t border-zinc-200 bg-white px-5 py-4">
              <div className="flex items-center gap-2 rounded-xl border border-zinc-200 px-2 py-1.5">
                <button
                  type="button"
                  disabled={!canAddToCart}
                  onClick={() => setModalQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="rounded-lg p-1 text-zinc-700 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-5 text-center text-sm font-bold">
                  {modalQuantity}
                </span>
                <button
                  type="button"
                  disabled={!canAddToCart}
                  onClick={() => setModalQuantity((q) => Math.min(50, q + 1))}
                  aria-label="Increase quantity"
                  className="rounded-lg p-1 text-zinc-700 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={!canAddToCart}
                onClick={handleAddFromModal}
                className="flex-1 rounded-xl bg-[#E4002B] py-3 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:cursor-not-allowed disabled:bg-zinc-400"
              >
                {!canAddToCart
                  ? "Restaurant Closed — Enable Pre-Order"
                  : `Add to Cart — Rs. ${(
                      ((selectedProduct.variants?.find(
                        (v) => v.name === selectedVariantName
                      )?.pricePkr ??
                        selectedProduct.variants?.[0]?.pricePkr ??
                        selectedProduct.pricePkr) +
                        Object.values(selectedAddons).reduce(
                          (s, o) => s + o.pricePkr,
                          0
                        )) *
                      modalQuantity
                    ).toLocaleString()}`}
              </button>
            </div>
          </div>
        </div>
      )}
      <CustomerQuickLoginModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onSuccess={handleCustomerLoginSuccess}
      />
    </div>
  );
}
