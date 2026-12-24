"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BadgePercent,
  Bike,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  Gift,
  Globe,
  Heart,
  LocateFixed,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Store,
  User,
  X,
} from "lucide-react";
import type { CustomerPastOrder } from "@/app/api/customer/me/route";
import { CustomerCravingNotifier } from "@/components/CustomerCravingNotifier";
import { HomeBannerSlider } from "@/components/HomeBannerSlider";
import {
  KhaofoxMobileAppShell,
  type MobileAppTab,
} from "@/components/KhaofoxMobileAppShell";
import { FooterInstallAppButton } from "@/components/PwaInstallPrompt";
import type {
  AreaOption,
  HomeBanner,
  PublicRestaurant,
  PublicSearchDish,
} from "@/lib/restaurants";
import { getEffectiveDeliveryTimeMins } from "@/lib/delivery-pricing";
import {
  computeEffectiveIsOpen,
  formatStoreHours,
} from "@/lib/store-hours";

interface ZeelemaHomeProps {
  initialRestaurants: PublicRestaurant[];
  areas: AreaOption[];
  initialBanners?: HomeBanner[];
  initialDishes?: PublicSearchDish[];
}

const CATEGORIES = [
  { id: "All", label: "All", image: "/categories/all.jpg", keywords: [] as readonly string[] },
  { id: "Pizza", label: "Pizza", image: "/categories/pizza.jpg", keywords: ["pizza", "crust", "calzone"] as readonly string[] },
  { id: "Burger", label: "Burger", image: "/categories/zinger.jpg", keywords: ["burger", "zinger", "patty"] as readonly string[] },
  { id: "Shawarma", label: "Shawarma", image: "/categories/shawarma.jpg", keywords: ["shawarma", "shwarma", "wrap", "paratha roll", "platter"] as readonly string[] },
  { id: "Nuggets", label: "Nuggets", image: "/categories/nuggets.jpg", keywords: ["nugget", "nuggets", "wings", "hot wings", "strips"] as readonly string[] },
  { id: "Biryani", label: "Biryani", image: "/categories/biryani.jpg", keywords: ["biryani", "pulao"] as readonly string[] },
  { id: "Chai", label: "Chai", image: "/categories/chai.jpg", keywords: ["chai", "tea", "coffee", "shake", "shakes"] as readonly string[] },
  { id: "Desserts", label: "Desserts", image: "/categories/desserts.jpg", keywords: ["dessert", "cake", "sweet", "ice cream", "brownie", "kheer"] as readonly string[] },
] as const;

const CATEGORY_KEYWORDS_MAP: Record<string, readonly string[]> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id.toLowerCase(), c.keywords])
);

const COPY = {
  en: {
    tagline: "Dil Se, Ghar Tak",
    newAddress: "New address",
    selectAddress: "Select your area",
    deliveringTo: "Delivering to",
    liveLocation: "Live GPS • Auto",
    detectingLoc: "Detecting location...",
    nearestTag: "Nearest",
    useLiveGps: "Use Real-Time GPS Location",
    useLiveGpsSub:
      "Auto-selects Dhok Amb, Sohawa, Gujar Khan, Jhelum, Chakwal, or Dina near you",
    login: "Log in",
    signup: "Sign up for free delivery",
    langCode: "EN",
    heroBadge: "Khaofox • Cash on Delivery",
    heroTitlePrefix: "Order with",
    heroTitleBrand: "Khaofox",
    heroSubtitle:
      "Dil Se, Ghar Tak — Fresh Pizza, Burgers, Shawarma & Nuggets delivered straight from your favorite local restaurants.",
    findFood: "Find Food",
    cravingTitle: "What are you craving?",
    popularTitle: "Popular Restaurants",
    allRestaurantsTitle: "All Restaurants",
    fastDelivery: "20–35 min local delivery",
    codHighlight: "Pay Cash on Delivery",
    localTop: "Top local kitchens",
    searchPlaceholder: "Pizza, Burger, Shawarma, Nuggets search karo...",
    allAreas: "All Areas",
    sponsored: "Sponsored",
    mins: "mins",
    codBadge: "Cash on Delivery",
    noResults: "No restaurants found for your search.",
    partnerNote: "Restaurant owner? Partner Dashboard coming in Step 3.",
    footerAbout: "Local food marketplace on Khaofox. Cash on Delivery directly to the restaurant.",
    footerCities: "Cities",
    footerPartner: "For Restaurants",
    footerPartnerLink: "Register as a Partner",
    footerPartnerLogin: "Partner Login",
    footerSponsorLink: "Sponsor Ads (Rs. 2,000 / 6 days)",
    footerFollow: "Connect",
    footerRights: "All rights reserved.",
  },
  ur: {
    tagline: "دل سے، گھر تک",
    newAddress: "نیا پتہ",
    selectAddress: "اپنا علاقہ منتخب کریں",
    deliveringTo: "ڈیلیوری علاقہ",
    liveLocation: "لائیو لوکیشن • آٹو",
    detectingLoc: "لوکیشن تلاش ہو رہی ہے...",
    nearestTag: "قریب ترین",
    useLiveGps: "ریئل ٹائم GPS لوکیشن استعمال کریں",
    useLiveGpsSub:
      "آپ کے قریب ڈھوک امب، سوہاوہ، گوجرخان، جہلم، چکوال یا دینہ خودکار منتخب ہوگا",
    login: "لاگ ان",
    signup: "فری ڈیلیوری کے لیے سائن اپ",
    langCode: "اردو",
    heroBadge: "کھاؤفاکس • کیش آن ڈیلیوری",
    heroTitlePrefix: "آرڈر کریں",
    heroTitleBrand: "کھاؤفاکس کے ساتھ",
    heroSubtitle:
      "دل سے، گھر تک — اپنے قریبی ریسٹورنٹس سے تازہ پیزا، برگر، شوارما اور نگٹس منگوائیں۔",
    findFood: "کھانا تلاش کریں",
    cravingTitle: "آج کیا کھانے کا دل ہے؟",
    popularTitle: "مشہور ریسٹورنٹس",
    allRestaurantsTitle: "تمام ریسٹورنٹس",
    fastDelivery: "20 سے 35 منٹ میں ڈیلیوری",
    codHighlight: "کیش آن ڈیلیوری کی سہولت",
    localTop: "مقامی مشہور ریسٹورنٹس",
    searchPlaceholder: "پیزا، برگر، شوارما، نگٹس سرچ کریں...",
    allAreas: "تمام علاقے",
    sponsored: "اسپانسرڈ",
    mins: "منٹ",
    codBadge: "کیش آن ڈیلیوری",
    noResults: "اس تلاش کے لیے کوئی ریسٹورنٹ نہیں ملا۔",
    partnerNote: "ریسٹورنٹ اونر ہیں؟ پارٹنر ڈیش بورڈ اگلے مرحلے میں شامل ہوگا۔",
    footerAbout: "کھاؤفاکس کا مقامی فوڈ مارکیٹ پلیس — براہ راست کیش آن ڈیلیوری کے ساتھ۔",
    footerCities: "شہر",
    footerPartner: "ریسٹورنٹس کے لیے",
    footerPartnerLink: "پارٹنر رجسٹریشن",
    footerPartnerLogin: "پارٹنر لاگ ان",
    footerSponsorLink: "اسپانسر ایڈز",
    footerFollow: "رابطہ",
    footerRights: "جملہ حقوق محفوظ ہیں۔",
  },
} as const;

const RESTAURANT_IMAGE_MAP: Record<string, string> = {
  shawarma: "/categories/shawarma.jpg",
  nuggets: "/categories/nuggets.jpg",
  wings: "/categories/nuggets.jpg",
  zinger: "/categories/zinger.jpg",
  burger: "/categories/zinger.jpg",
  pizza: "/categories/pizza.jpg",
  biryani: "/categories/biryani.jpg",
  chai: "/categories/chai.jpg",
  desserts: "/categories/desserts.jpg",
};

function getRestaurantCoverImage(categories: string[]): string {
  for (const cat of categories) {
    const low = cat.trim().toLowerCase();
    const direct = RESTAURANT_IMAGE_MAP[low];
    if (direct) return direct;
    if (low.includes("pizza")) return "/categories/pizza.jpg";
    if (low.includes("zinger") || low.includes("burger")) return "/categories/zinger.jpg";
    if (low.includes("shawarma")) return "/categories/shawarma.jpg";
    if (low.includes("nugget") || low.includes("wing")) return "/categories/nuggets.jpg";
    if (low.includes("biryani")) return "/categories/biryani.jpg";
    if (low.includes("chai")) return "/categories/chai.jpg";
    if (low.includes("dessert") || low.includes("sweet")) return "/categories/desserts.jpg";
  }
  return "/categories/all.jpg";
}

function RestaurantCard({
  restaurant,
  minsLabel,
  codLabel,
  fulfillmentMode,
  isFavorite,
  onToggleFavorite,
}: {
  restaurant: PublicRestaurant;
  sponsoredLabel: string;
  minsLabel: string;
  codLabel: string;
  fulfillmentMode: "delivery" | "pickup";
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
}) {
  const coverImage =
    restaurant.bannerUrl ??
    restaurant.logoUrl ??
    getRestaurantCoverImage(restaurant.categories);
  const logoImage = restaurant.logoUrl;
  const logoInitials = restaurant.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase() || "KF";

  return (
    <Link
      href={`/restaurants/${restaurant.areaSlug}/${restaurant.slug}?mode=${fulfillmentMode}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-2xs transition duration-200 hover:border-rose-200 hover:shadow-md focus:outline-none"
    >
      {/* Image Container with Floating Rating, Open Badge, Circular Logo & Favorite Heart */}
      <div className="relative h-28 w-full overflow-hidden bg-[#F7F7F7] sm:h-40">
        <Image
          src={coverImage}
          alt={restaurant.name}
          width={360}
          height={220}
          unoptimized={
            coverImage.startsWith("data:") ||
            coverImage.startsWith("/api/media/")
          }
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />

        {/* Top-Left Live Open & Ad Pills */}
        {(restaurant.isOpen || restaurant.isSponsored) && (
          <div className="absolute top-2 left-2 z-10 flex items-center gap-1">
            {restaurant.isOpen && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 shadow-xs backdrop-blur-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Open
              </span>
            )}
            {restaurant.isSponsored && (
              <span className="rounded-full bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                Ad
              </span>
            )}
          </div>
        )}

        {/* Top-Right Favorite Heart */}
        <button
          type="button"
          aria-label={`Favorite ${restaurant.name}`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleFavorite(restaurant.id);
          }}
          className="absolute top-2 right-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-zinc-700 shadow-xs transition hover:scale-105"
        >
          <Heart
            className={`h-3.5 w-3.5 ${
              isFavorite ? "fill-[#E11D48] text-[#E11D48]" : "text-zinc-700"
            }`}
            strokeWidth={2.2}
          />
        </button>

        {/* Bottom-Left Rating Pill */}
        <span className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-0.5 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-extrabold text-zinc-900 shadow-xs backdrop-blur-xs sm:text-[11px]">
          <Star
            className={`h-3 w-3 ${
              restaurant.reviewCount > 0
                ? "fill-amber-400 text-amber-400"
                : "text-amber-400"
            }`}
          />
          <span>{restaurant.rating.toFixed(1)}</span>
          <span className="font-medium text-zinc-500">
            ({restaurant.reviewCount})
          </span>
        </span>

        {/* Bottom-Right Circular Restaurant Logo */}
        <div className="absolute right-2 bottom-2 z-10 flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-white shadow-md sm:h-12 sm:w-12">
          {logoImage ? (
            <Image
              src={logoImage}
              alt={`${restaurant.name} logo`}
              width={48}
              height={48}
              unoptimized={
                logoImage.startsWith("data:") ||
                logoImage.startsWith("/api/media/")
              }
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#E11D48] to-[#9F1239] text-[11px] font-extrabold tracking-tight text-white sm:text-xs">
              {logoInitials}
            </span>
          )}
        </div>

        {!restaurant.isOpen && (
          <div className="absolute inset-0 z-[5] flex flex-col items-center justify-center gap-1 bg-black/60 px-2 pb-4 text-center">
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#E11D48] shadow-sm sm:px-3 sm:py-1 sm:text-xs">
              Closed Now
            </span>
            <span className="rounded-full bg-black/65 px-2 py-0.5 text-[9px] font-semibold text-white sm:text-[10px]">
              {formatStoreHours(restaurant.openingTime, restaurant.closingTime)}
            </span>
          </div>
        )}
      </div>

      {/* Structured Compact Info Body */}
      <div className="flex flex-1 flex-col p-2.5 sm:p-3.5">
        {/* Row 1: Restaurant Name */}
        <h3 className="truncate text-[13px] font-extrabold tracking-tight text-zinc-900 sm:text-[15px]">
          {restaurant.name}
        </h3>

        {/* Row 2: Time • Area */}
        <p className="mt-0.5 truncate text-[11px] font-medium text-zinc-500">
          {fulfillmentMode === "pickup" || !restaurant.deliveryEnabled
            ? `Pick-up 15m • ${restaurant.areaName}`
            : `${getEffectiveDeliveryTimeMins(
                restaurant.deliveryTimeMins,
                restaurant.busyMode,
                restaurant.busyExtraMins
              )} ${minsLabel}${restaurant.busyMode ? " • Busy" : ""} • ${restaurant.areaName}`}
        </p>

        {/* Row 3: Delivery Fee + Min Order (Clean single line, zero stray dots) */}
        <div className="mt-1.5 flex items-center gap-1 truncate text-[10.5px] font-bold sm:text-[11px]">
          <span className="inline-flex shrink-0 items-center gap-1 text-[#E11D48]">
            <Bike className="h-3 w-3 shrink-0" />
            <span>
              {!restaurant.deliveryEnabled ? (
                "Pickup Only"
              ) : restaurant.deliveryFeePkr > 0 ? (
                `Rs. ${restaurant.deliveryFeePkr}`
              ) : restaurant.minOrderPkr > 0 ? (
                <>
                  Free<span className="hidden sm:inline"> Delivery</span>
                </>
              ) : (
                "Free Delivery"
              )}
            </span>
          </span>
          {restaurant.minOrderPkr > 0 && (
            <span className="truncate text-[10px] font-medium text-zinc-500 sm:text-[11px]">
              • Min Rs. {restaurant.minOrderPkr.toLocaleString()}
            </span>
          )}
        </div>

        {/* Row 4: Hours + COD (Clean compact footer) */}
        <p className="mt-1 flex items-center gap-1 truncate text-[10px] font-medium text-zinc-400 sm:text-[11px]">
          <Clock className="h-3 w-3 shrink-0 text-zinc-400" />
          <span className="truncate">
            {formatStoreHours(restaurant.openingTime, restaurant.closingTime)}
          </span>
          <span className="hidden text-zinc-300 sm:inline">•</span>
          <span className="hidden shrink-0 text-zinc-500 sm:inline">{codLabel}</span>
        </p>

        {/* Row 5: Offer Pill (Readable concise highlight on mobile, full on desktop) */}
        {restaurant.offerText && (
          <div className="mt-auto pt-2">
            <span className="inline-flex max-w-full items-center gap-1 rounded-lg bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-[#E11D48]">
              <BadgePercent className="h-3 w-3 shrink-0" />
              <span className="truncate sm:hidden">
                {restaurant.offerText.split("•")[0].trim()}
              </span>
              <span className="hidden truncate sm:inline">
                {restaurant.offerText}
              </span>
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}

export function ZeelemaHome({
  initialRestaurants,
  areas,
  initialBanners = [],
  initialDishes = [],
}: ZeelemaHomeProps) {
  const [restaurants, setRestaurants] =
    useState<PublicRestaurant[]>(initialRestaurants);
  const [lang, setLang] = useState<"en" | "ur">("en");
  const [selectedArea, setSelectedArea] = useState<string>("all");
  const [smartFilter, setSmartFilter] = useState<
    | "all"
    | "open"
    | "free_delivery"
    | "fastest"
    | "top_rated"
    | "under_500"
    | "deals"
    | "favorites"
  >("all");
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [areaMenuOpen, setAreaMenuOpen] = useState(false);
  const [mobileLocationSheetOpen, setMobileLocationSheetOpen] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [isLiveLocation, setIsLiveLocation] = useState(false);
  const [liveNearestSlug, setLiveNearestSlug] = useState<string | null>(null);
  const [livePlaceLabel, setLivePlaceLabel] = useState<string | null>(null);
  const [liveDistanceKm, setLiveDistanceKm] = useState<number | null>(null);
  const [locationDetectNote, setLocationDetectNote] = useState<string | null>(
    null
  );
  const geoWatchIdRef = useRef<number | null>(null);
  const lastGeocodedCoordsRef = useRef<{ lat: number; lng: number } | null>(null);

  function stopLocationWatch() {
    if (
      geoWatchIdRef.current !== null &&
      typeof navigator !== "undefined" &&
      "geolocation" in navigator
    ) {
      navigator.geolocation.clearWatch(geoWatchIdRef.current);
      geoWatchIdRef.current = null;
    }
  }

  function selectArea(slug: string, options?: { manual?: boolean }) {
    const isManual = options?.manual ?? true;
    setSelectedArea(slug);
    setLocationDetectNote(null);
    if (isManual) {
      setIsLiveLocation(false);
      stopLocationWatch();
    }
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("zeelema_selected_area", slug);
        window.localStorage.setItem("zeelema_area_manual", isManual ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
    }
  }

  function haversineKm(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number
  ): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function detectNearestAreaWithDistance(
    lat: number,
    lng: number
  ): { slug: string; distanceKm: number } {
    // Coordinates: Sohawa, Gujar Khan, Dhok Amb, Jhelum, Chakwal, Dina
    const KNOWN_AREAS = [
      { slug: "sohawa", lat: 33.1333, lng: 73.4167 },
      { slug: "gujar-khan", lat: 33.2556, lng: 73.3047 },
      { slug: "dhok-amb", lat: 33.0998, lng: 73.2934 },
      { slug: "jhelum", lat: 32.9425, lng: 73.7257 },
      { slug: "chakwal", lat: 32.9328, lng: 72.863 },
      { slug: "dina", lat: 33.0281, lng: 73.6003 },
    ];

    let preferred = KNOWN_AREAS[0].slug;
    let bestDist = Infinity;
    for (const candidate of KNOWN_AREAS) {
      const dist = haversineKm(lat, lng, candidate.lat, candidate.lng);
      if (dist < bestDist) {
        bestDist = dist;
        preferred = candidate.slug;
      }
    }
    if (areas.some((a) => a.slug === preferred)) {
      return { slug: preferred, distanceKm: Number(bestDist.toFixed(1)) };
    }
    return { slug: areas[0]?.slug ?? "all", distanceKm: Number(bestDist.toFixed(1)) };
  }

  async function applyLivePosition(
    lat: number,
    lng: number,
    options?: { forceReverseGeocode?: boolean; closeMenus?: boolean }
  ) {
    const nearest = detectNearestAreaWithDistance(lat, lng);
    let detectedSlug = nearest.slug;
    let detectedDistanceKm = nearest.distanceKm;
    let detectedCityLabel: string | null = null;
    let detectedAddress: string | null = null;

    // Immediately switch to coordinate-nearest area for zero-latency UX
    setLiveNearestSlug(detectedSlug);
    setLiveDistanceKm(detectedDistanceKm);
    setIsLiveLocation(true);
    selectArea(detectedSlug, { manual: false });

    const prevCoords = lastGeocodedCoordsRef.current;
    const movedKm = prevCoords
      ? haversineKm(prevCoords.lat, prevCoords.lng, lat, lng)
      : Infinity;

    if (options?.forceReverseGeocode || movedKm > 0.15) {
      lastGeocodedCoordsRef.current = { lat, lng };
      try {
        const res = await fetch(
          `/api/geocode/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const geo = (await res.json()) as {
            areaSlug?: string;
            areaName?: string;
            city?: string;
            address?: string;
            distanceKm?: number;
          };
          if (geo.areaSlug && areas.some((a) => a.slug === geo.areaSlug)) {
            detectedSlug = geo.areaSlug;
          }
          if (typeof geo.distanceKm === "number" && Number.isFinite(geo.distanceKm)) {
            detectedDistanceKm = geo.distanceKm;
          }
          if (geo.city) detectedCityLabel = geo.city;
          if (geo.address) detectedAddress = geo.address;
        }
      } catch {
        // Keep coordinate-based nearest area
      }

      setLiveNearestSlug(detectedSlug);
      setLiveDistanceKm(detectedDistanceKm);
      if (detectedCityLabel) {
        setLivePlaceLabel(detectedCityLabel);
      }
      selectArea(detectedSlug, { manual: false });

      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            "khaofox_live_location",
            JSON.stringify({
              areaSlug: detectedSlug,
              city: detectedCityLabel,
              address: detectedAddress,
              latitude: Number(lat.toFixed(6)),
              longitude: Number(lng.toFixed(6)),
              updatedAt: Date.now(),
            })
          );
        } catch {
          // Ignore storage errors
        }
      }
    }

    const matchedName =
      areas.find((a) => a.slug === detectedSlug)?.name ??
      detectedCityLabel ??
      "your area";
    setLocationDetectNote(
      `Live GPS: ${matchedName}${
        detectedDistanceKm <= 40 ? ` (~${detectedDistanceKm} km)` : ""
      }`
    );
    setDetectingLocation(false);
    if (options?.closeMenus) {
      setAreaMenuOpen(false);
      setMobileLocationSheetOpen(false);
    }
  }

  function startRealtimeLocationWatch() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      return;
    }
    stopLocationWatch();
    try {
      geoWatchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          void applyLivePosition(pos.coords.latitude, pos.coords.longitude, {
            forceReverseGeocode: false,
            closeMenus: false,
          });
        },
        () => {
          // Ignore intermittent watch errors
        },
        { enableHighAccuracy: false, maximumAge: 30_000, timeout: 15_000 }
      );
    } catch {
      // Ignore watch errors
    }
  }

  function handleAutoDetectLocation(closeMenus = true) {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLocationDetectNote("Location detection is not supported in this browser.");
      return;
    }
    setDetectingLocation(true);
    setLocationDetectNote(null);

    const onSuccess = (pos: GeolocationPosition) => {
      void applyLivePosition(pos.coords.latitude, pos.coords.longitude, {
        forceReverseGeocode: true,
        closeMenus,
      });
      startRealtimeLocationWatch();
    };

    const onFinalError = () => {
      setDetectingLocation(false);
      setLocationDetectNote(
        "GPS access denied or unavailable. Please enable location or select your city manually."
      );
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      () => {
        // Fallback to network/coarse GPS if high accuracy times out indoors
        navigator.geolocation.getCurrentPosition(onSuccess, onFinalError, {
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 120_000,
        });
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 15_000 }
    );
  }

  useEffect(() => {
    let active = true;
    const saved =
      typeof window !== "undefined"
        ? window.localStorage.getItem("zeelema_selected_area")
        : null;
    const isManualOverride =
      typeof window !== "undefined" &&
      window.localStorage.getItem("zeelema_area_manual") === "1";

    if (
      saved &&
      (saved === "all" || areas.some((a) => a.slug === saved))
    ) {
      Promise.resolve().then(() => {
        if (active) setSelectedArea(saved);
      });
      if (isManualOverride) {
        return () => {
          active = false;
          stopLocationWatch();
        };
      }
    }

    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      Promise.resolve().then(() => {
        if (active) setDetectingLocation(true);
      });
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (!active) return;
          void applyLivePosition(pos.coords.latitude, pos.coords.longitude, {
            forceReverseGeocode: true,
            closeMenus: false,
          });
          startRealtimeLocationWatch();
        },
        () => {
          if (active) setDetectingLocation(false);
        },
        { enableHighAccuracy: true, timeout: 7000, maximumAge: 60_000 }
      );
    }

    return () => {
      active = false;
      stopLocationWatch();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areas]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authStep, setAuthStep] = useState<
    | "welcome"
    | "email"
    | "email_otp"
    | "login"
    | "signup"
    | "whatsapp_phone"
    | "whatsapp_otp"
    | "whatsapp_profile"
    | "set_password"
  >("welcome");
  const [otpCode, setOtpCode] = useState("");
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [customerUser, setCustomerUser] = useState<{
    customerId: string;
    name: string;
    phone: string;
    email: string;
    defaultAddress: string | null;
  } | null>(null);
  const [pastOrders, setPastOrders] = useState<CustomerPastOrder[]>([]);
  const [ordersModalOpen, setOrdersModalOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authName, setAuthName] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [authAddress, setAuthAddress] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authReferralCode, setAuthReferralCode] = useState("");
  const [referralEnabled, setReferralEnabled] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [fulfillmentMode, setFulfillmentMode] = useState<"delivery" | "pickup">(
    "delivery"
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [showAllMatchedDishes, setShowAllMatchedDishes] = useState(false);
  const [mobileAppTab, setMobileAppTab] = useState<MobileAppTab>("food");
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active || typeof window === "undefined") return;
      try {
        const raw = window.localStorage.getItem("khaofox_favorites");
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) {
            setFavoriteIds(parsed.filter((x): x is string => typeof x === "string"));
          }
        }
      } catch {
        // Ignore
      }
    });
    return () => {
      active = false;
    };
  }, []);

  function handleToggleFavorite(restaurantId: string) {
    setFavoriteIds((prev) => {
      const exists = prev.includes(restaurantId);
      const next = exists
        ? prev.filter((id) => id !== restaurantId)
        : [...prev, restaurantId];
      try {
        window.localStorage.setItem("khaofox_favorites", JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }
  const areaDropdownRef = useRef<HTMLDivElement>(null);
  const userDropdownRef = useRef<HTMLDivElement>(null);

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

    void Promise.resolve().then(() => {
      if (!active || typeof window === "undefined") return;
      const refParam = new URLSearchParams(window.location.search).get("ref");
      if (refParam) {
        setAuthReferralCode(refParam.trim().toUpperCase());
      }
    });

    fetch("/api/customer/me", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: {
        customer?: {
          customerId: string;
          name: string;
          phone: string;
          email: string;
          defaultAddress: string | null;
        } | null;
        orders?: CustomerPastOrder[];
      }) => {
        if (!active) return;
        setCustomerUser(data.customer ?? null);
        setPastOrders(data.orders ?? []);
      })
      .catch(() => {
        // Ignore
      });
    const handleBlocked = () => {
      if (!active) return;
      setCustomerUser(null);
      setPastOrders([]);
      setOrdersModalOpen(false);
    };
    window.addEventListener("khaofox:user-blocked", handleBlocked);

    return () => {
      active = false;
      window.removeEventListener("khaofox:user-blocked", handleBlocked);
    };
  }, []);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        areaDropdownRef.current &&
        !areaDropdownRef.current.contains(e.target as Node)
      ) {
        setAreaMenuOpen(false);
      }
      if (
        userDropdownRef.current &&
        !userDropdownRef.current.contains(e.target as Node)
      ) {
        setUserMenuOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAreaMenuOpen(false);
        setUserMenuOpen(false);
        setAuthModalOpen(false);
        setOrdersModalOpen(false);
        setFilterDrawerOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const selectedAreaLabel =
    selectedArea === "all"
      ? COPY[lang].selectAddress
      : areas.find((a) => a.slug === selectedArea)?.name ??
        COPY[lang].selectAddress;

  async function handleCustomerAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);

    try {
      const endpoint =
        authMode === "signup"
          ? "/api/customer/register"
          : "/api/customer/login";
      const payload =
        authMode === "signup"
          ? {
              name: authName,
              phone: authPhone,
              email: authEmail,
              password: authPassword,
              defaultAddress: authAddress,
              referralCode: referralEnabled ? authReferralCode.trim() : "",
            }
          : { identifier: authEmail, email: authEmail, password: authPassword };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        customer?: {
          customerId: string;
          name: string;
          phone: string;
          email: string;
          defaultAddress: string | null;
        };
      };

      if (!response.ok || !data.ok || !data.customer) {
        setAuthError(data.error ?? "Authentication failed.");
        return;
      }

      setCustomerUser(data.customer);
      setAuthModalOpen(false);

      // Refresh customer orders history
      const meRes = await fetch("/api/customer/me", { cache: "no-store" });
      if (meRes.ok) {
        const meData = (await meRes.json()) as {
          orders?: CustomerPastOrder[];
        };
        setPastOrders(meData.orders ?? []);
      }
    } catch {
      setAuthError("Network error. Please try again.");
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleCustomerLogout() {
    await fetch("/api/customer/logout", { method: "POST" });
    setCustomerUser(null);
    setPastOrders([]);
    setOrdersModalOpen(false);
  }

  const t = COPY[lang];

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setRestaurants(initialRestaurants);
    });
    return () => {
      active = false;
    };
  }, [initialRestaurants]);

  // Real-time restaurant Open/Close & Timings sync (SSE + visibility fallback — zero page refresh!)
  useEffect(() => {
    let active = true;

    type StatusItem = {
      id: string;
      slug: string;
      manualIsOpen: boolean;
      isOpen: boolean;
      openingTime: string;
      closingTime: string;
      enforceSchedule: boolean;
      busyMode?: boolean;
      busyExtraMins?: number;
      deliveryEnabled?: boolean;
      pickupEnabled?: boolean;
      rating?: number;
      reviewCount?: number;
    };

    const applyUpdates = (items: StatusItem[]) => {
      if (!active || items.length === 0) return;
      const bySlug = new Map(items.map((x) => [x.slug.toLowerCase(), x]));
      setRestaurants((prev) =>
        prev.map((r) => {
          const upd = bySlug.get(r.slug.toLowerCase());
          if (!upd) return r;
          return {
            ...r,
            manualIsOpen: upd.manualIsOpen,
            openingTime: upd.openingTime,
            closingTime: upd.closingTime,
            enforceSchedule: upd.enforceSchedule,
            busyMode:
              typeof upd.busyMode === "boolean" ? upd.busyMode : r.busyMode,
            busyExtraMins:
              typeof upd.busyExtraMins === "number"
                ? upd.busyExtraMins
                : r.busyExtraMins,
            deliveryEnabled:
              typeof upd.deliveryEnabled === "boolean"
                ? upd.deliveryEnabled
                : r.deliveryEnabled,
            pickupEnabled:
              typeof upd.pickupEnabled === "boolean"
                ? upd.pickupEnabled
                : r.pickupEnabled,
            rating:
              typeof upd.rating === "number" ? upd.rating : r.rating,
            reviewCount:
              typeof upd.reviewCount === "number"
                ? upd.reviewCount
                : r.reviewCount,
            isOpen: computeEffectiveIsOpen({
              manualIsOpen: upd.manualIsOpen,
              openingTime: upd.openingTime,
              closingTime: upd.closingTime,
              enforceSchedule: upd.enforceSchedule,
            }),
          };
        })
      );
    };

    const fetchStatusSnapshot = async () => {
      try {
        const res = await fetch("/api/restaurants/status", {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { restaurants?: StatusItem[] };
        if (data.restaurants) applyUpdates(data.restaurants);
      } catch {
        // Ignore transient errors
      }
    };

    let es: EventSource | null = null;
    if (typeof EventSource !== "undefined") {
      es = new EventSource("/api/restaurants/status/stream");
      es.addEventListener("snapshot", (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as {
            restaurants?: StatusItem[];
          };
          if (parsed.restaurants) applyUpdates(parsed.restaurants);
        } catch {
          // Ignore
        }
      });
      es.addEventListener("status", (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as StatusItem;
          if (parsed?.slug) applyUpdates([parsed]);
        } catch {
          // Ignore
        }
      });
      es.addEventListener("review", (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as {
            slug?: string;
            rating?: number;
            reviewCount?: number;
          };
          if (!parsed?.slug) return;
          const targetSlug = parsed.slug.toLowerCase();
          setRestaurants((prev) =>
            prev.map((r) =>
              r.slug.toLowerCase() === targetSlug
                ? {
                    ...r,
                    rating:
                      typeof parsed.rating === "number"
                        ? parsed.rating
                        : r.rating,
                    reviewCount:
                      typeof parsed.reviewCount === "number"
                        ? parsed.reviewCount
                        : r.reviewCount,
                  }
                : r
            )
          );
        } catch {
          // Ignore
        }
      });
    }

    // Immediately fetch fresh status from DB on mount (bypasses any serverless SSR cache)
    void fetchStatusSnapshot();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchStatusSnapshot();
      }
    };
    window.addEventListener("focus", handleVisibility);
    document.addEventListener("visibilitychange", handleVisibility);

    // Exact wall-clock schedule tick every 2s (0 network cost — flips Open/Closed right on the minute!)
    const clockTimer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setRestaurants((prev) => {
        let changed = false;
        const next = prev.map((r) => {
          const computed = computeEffectiveIsOpen({
            manualIsOpen: r.manualIsOpen,
            openingTime: r.openingTime,
            closingTime: r.closingTime,
            enforceSchedule: r.enforceSchedule,
          });
          if (computed === r.isOpen) return r;
          changed = true;
          return { ...r, isOpen: computed };
        });
        return changed ? next : prev;
      });
    }, 2_000);

    // Periodic live DB snapshot sync every 15s (reliable on Vercel Serverless even if SSE reconnects)
    const fallbackTimer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void fetchStatusSnapshot();
    }, 15_000);

    return () => {
      active = false;
      es?.close();
      window.removeEventListener("focus", handleVisibility);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(clockTimer);
      window.clearInterval(fallbackTimer);
    };
  }, []);

  // Pre-compute O(1) category & menu search index once so category clicks filter in nanoseconds
  const restaurantSearchIndex = useMemo(() => {
    const haystacks = new Map<string, string>();
    const categoryMatches = new Map<string, Set<string>>();

    for (const cat of CATEGORIES) {
      if (cat.id !== "All") {
        categoryMatches.set(cat.id.toLowerCase(), new Set<string>());
      }
    }

    for (const r of restaurants) {
      const menuHaystack = [
        r.name,
        r.areaName,
        r.offerText ?? "",
        ...r.categories,
        r.menuSearchText ?? "",
      ]
        .join(" ")
        .toLowerCase();
      haystacks.set(r.id, menuHaystack);

      for (const cat of CATEGORIES) {
        if (cat.id === "All") continue;
        const catKey = cat.id.toLowerCase();
        const kws = CATEGORY_KEYWORDS_MAP[catKey] ?? [catKey];
        if (kws.some((kw) => menuHaystack.includes(kw))) {
          categoryMatches.get(catKey)?.add(r.id);
        }
      }
    }

    return { haystacks, categoryMatches };
  }, [restaurants]);

  const filteredRestaurants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const selectedCatKey = selectedCategory.toLowerCase();
    const matchedCatIds =
      selectedCategory !== "All"
        ? restaurantSearchIndex.categoryMatches.get(selectedCatKey)
        : null;

    const list = restaurants.filter((restaurant) => {
      if (selectedArea !== "all" && restaurant.areaSlug !== selectedArea) {
        return false;
      }

      if (selectedCategory !== "All") {
        if (matchedCatIds) {
          if (!matchedCatIds.has(restaurant.id)) return false;
        } else {
          const hay = restaurantSearchIndex.haystacks.get(restaurant.id) ?? "";
          if (!hay.includes(selectedCatKey)) return false;
        }
      }

      if (smartFilter === "open" && !restaurant.isOpen) return false;
      if (
        smartFilter === "free_delivery" &&
        !(restaurant.deliveryEnabled && (restaurant.deliveryFeePkr === 0 || restaurant.freeDeliveryMinPkr > 0))
      ) {
        return false;
      }
      if (smartFilter === "top_rated" && restaurant.rating < 4.5) return false;
      if (
        smartFilter === "under_500" &&
        (restaurant.minMenuPricePkr === null ||
          restaurant.minMenuPricePkr === undefined ||
          restaurant.minMenuPricePkr > 500)
      ) {
        return false;
      }
      if (smartFilter === "deals" && !restaurant.hasDeals) return false;
      if (smartFilter === "favorites" && !favoriteIds.includes(restaurant.id)) {
        return false;
      }

      if (!q) return true;

      const haystack = restaurantSearchIndex.haystacks.get(restaurant.id) ?? "";
      return haystack.includes(q);
    });

    if (smartFilter === "fastest") {
      return [...list].sort(
        (a, b) =>
          getEffectiveDeliveryTimeMins(a.deliveryTimeMins, a.busyMode, a.busyExtraMins) -
          getEffectiveDeliveryTimeMins(b.deliveryTimeMins, b.busyMode, b.busyExtraMins)
      );
    }
    if (smartFilter === "top_rated") {
      return [...list].sort((a, b) => b.rating - a.rating);
    }
    return list;
  }, [restaurants, restaurantSearchIndex, selectedArea, selectedCategory, searchQuery, smartFilter, favoriteIds]);


  const areaRestaurantCounts = useMemo(() => {
    const counts: Record<string, number> = { all: restaurants.length };
    for (const r of restaurants) {
      counts[r.areaSlug] = (counts[r.areaSlug] ?? 0) + 1;
    }
    return counts;
  }, [restaurants]);

  // Pre-indexed live dish lookup for instant nanosecond dish search ("Crown Crust", "Zinger", "Deal", etc.)
  const indexedDishes = useMemo(
    () =>
      initialDishes.map((dish) => ({
        dish,
        searchText: `${dish.name} ${dish.category} ${dish.restaurantName} ${
          dish.isDeal ? "deal deals combo offer" : ""
        }`.toLowerCase(),
      })),
    [initialDishes]
  );

  const liveRestaurantMap = useMemo(
    () => new Map(restaurants.map((r) => [r.id, r])),
    [restaurants]
  );

  const matchingDishes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const tokens = q.split(/\s+/).filter(Boolean);

    const results: Array<{
      dish: PublicSearchDish;
      isOpen: boolean;
      deliveryTimeMins: number;
      score: number;
    }> = [];

    for (const entry of indexedDishes) {
      const { dish, searchText } = entry;
      if (selectedArea !== "all" && dish.areaSlug !== selectedArea) continue;

      const rest = liveRestaurantMap.get(dish.restaurantId);
      const isOpen = rest ? rest.isOpen : true;
      if (smartFilter === "open" && !isOpen) continue;
      if (smartFilter === "deals" && !dish.isDeal) continue;
      if (smartFilter === "under_500" && dish.pricePkr > 500) continue;
      if (
        smartFilter === "free_delivery" &&
        rest &&
        !(rest.deliveryEnabled && (rest.deliveryFeePkr === 0 || rest.freeDeliveryMinPkr > 0))
      ) {
        continue;
      }

      if (!tokens.every((tok) => searchText.includes(tok))) continue;

      const lowName = dish.name.toLowerCase();
      let score = 0;
      if (lowName.startsWith(q)) score += 4;
      else if (lowName.includes(q)) score += 2;
      if (isOpen) score += 2;
      if (dish.isDeal) score += 1;

      results.push({
        dish,
        isOpen,
        deliveryTimeMins: rest
          ? getEffectiveDeliveryTimeMins(
              rest.deliveryTimeMins,
              rest.busyMode,
              rest.busyExtraMins
            )
          : 30,
        score,
      });
    }

    results.sort((a, b) => b.score - a.score || a.dish.pricePkr - b.dish.pricePkr);
    return results;
  }, [indexedDishes, liveRestaurantMap, searchQuery, selectedArea, smartFilter]);

  useEffect(() => {
    function handleOutsideSearch(e: MouseEvent) {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideSearch);
    return () => document.removeEventListener("mousedown", handleOutsideSearch);
  }, []);

  return (
    <div
      dir={lang === "ur" ? "rtl" : "ltr"}
      className="min-h-screen overflow-x-clip bg-white pb-24 text-zinc-900 md:pb-0"
    >
      {/* MOBILE NATIVE-APP CRIMSON CURVED HEADER + HERO */}
      <section className="relative bg-gradient-to-b from-[#E11D48] via-[#E11D48] to-[#C81340] px-4 pt-3 pb-10 text-white md:hidden">
        {/* Row 1: Real Khaofox Logo + Favorite Heart + Language */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <a
              href="#"
              className="flex shrink-0 items-center rounded-full bg-white px-2.5 py-1 shadow-xs"
            >
              <Image
                src="/khaofox-logo.png"
                alt="Khaofox"
                width={108}
                height={32}
                priority
                className="h-5 w-auto object-contain"
              />
            </a>
            <button
              type="button"
              onClick={() => setMobileLocationSheetOpen(true)}
              className="flex min-w-0 items-center gap-1 text-left active:opacity-80"
            >
              <span className="relative flex shrink-0 items-center">
                <MapPin className="h-3.5 w-3.5 text-white" strokeWidth={2.5} />
                {isLiveLocation && (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#E11D48]" />
                )}
              </span>
              <span className="truncate text-xs font-bold tracking-tight text-white">
                {selectedAreaLabel}
              </span>
              <ChevronDown
                className="h-3.5 w-3.5 shrink-0 text-white/90"
                strokeWidth={2.6}
              />
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setSmartFilter((prev) =>
                  prev === "favorites" ? "all" : "favorites"
                )
              }
              aria-label="Favourite restaurants"
              className={`relative flex h-8 w-8 items-center justify-center rounded-full transition active:scale-95 ${
                smartFilter === "favorites"
                  ? "bg-white text-[#E11D48] shadow-sm"
                  : "bg-white/15 text-white backdrop-blur-xs"
              }`}
            >
              <Heart
                className={`h-4 w-4 ${
                  smartFilter === "favorites" || favoriteIds.length > 0
                    ? "fill-current"
                    : ""
                }`}
                strokeWidth={2.2}
              />
              {favoriteIds.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-extrabold text-zinc-900">
                  {favoriteIds.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleAutoDetectLocation(false)}
              disabled={detectingLocation}
              aria-label="Auto-detect GPS location"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs transition active:scale-95 disabled:opacity-60"
            >
              <LocateFixed
                className={`h-4 w-4 ${detectingLocation ? "animate-spin" : ""}`}
                strokeWidth={2.2}
              />
            </button>
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === "en" ? "ur" : "en"))}
              aria-label="Toggle language"
              className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs active:scale-95"
            >
              {t.langCode}
            </button>
          </div>
        </div>

        {/* Pure-White Pill Search Bar (Opens Instant Dish Search Tab) */}
        <button
          type="button"
          onClick={() => setMobileAppTab("search")}
          className="mt-3 flex w-full items-center gap-2.5 rounded-full bg-white px-4 py-2.5 text-left text-sm font-medium text-zinc-500 shadow-[0_6px_20px_rgba(0,0,0,0.12)] transition active:scale-[0.99]"
        >
          <Search className="h-4 w-4 shrink-0 text-zinc-500" strokeWidth={2.3} />
          <span className="truncate">
            {searchQuery.trim()
              ? searchQuery
              : "Search Khaofox — Pizza, Zinger, Deals..."}
          </span>
        </button>

        {/* Bold App Promo Strip inside Crimson Hero */}
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-[19px] font-extrabold leading-[1.2] tracking-tight text-white">
              {selectedArea !== "all"
                ? `Fresh local deals in ${selectedAreaLabel} — Cash on Delivery!`
                : "Fresh local pizza, burgers & free delivery deals!"}
            </h1>
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById("restaurants-list")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
              className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-white/95 hover:text-white"
            >
              <span>Order now</span>
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.8} />
            </button>
          </div>

          {/* Layered Circular Food Visuals */}
          <div className="relative h-20 w-24 shrink-0">
            <div className="absolute top-0 right-0 h-16 w-16 overflow-hidden rounded-full border-2 border-white/80 bg-white shadow-lg">
              <Image
                src="/categories/pizza.jpg"
                alt="Fresh Pizza"
                width={64}
                height={64}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="absolute bottom-0 left-0 h-12 w-12 overflow-hidden rounded-full border-2 border-white bg-white shadow-md">
              <Image
                src="/categories/zinger.jpg"
                alt="Crispy Zinger"
                width={48}
                height={48}
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* DESKTOP TOP NAVBAR (Clean White Header) */}
      <header className="sticky top-0 z-20 hidden border-b border-zinc-200/80 bg-white/95 shadow-2xs backdrop-blur-md md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-1.5 px-3 py-2 sm:gap-4 sm:px-4 sm:py-3">
          {/* Left: Khaofox Mascot Brand Logo */}
          <a href="#" className="flex shrink-0 items-center">
            <Image
              src="/khaofox-logo.png"
              alt="Khaofox"
              width={180}
              height={56}
              priority
              className="h-9 w-auto object-contain sm:h-12"
            />
          </a>

          {/* Center: Custom Beautiful Area Dropdown (Desktop) */}
          <div ref={areaDropdownRef} className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setAreaMenuOpen((prev) => !prev)}
              aria-expanded={areaMenuOpen}
              className="flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50/80 px-4 py-2 text-sm transition hover:border-amber-300 hover:bg-amber-50/40"
            >
              <span className="relative flex items-center">
                <MapPin className="h-4 w-4 shrink-0 text-[#E11D48]" strokeWidth={2.2} />
                {isLiveLocation && (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                )}
              </span>
              <span className="font-bold text-zinc-900">
                {isLiveLocation ? t.liveLocation : t.newAddress}
              </span>
              <span className="text-zinc-300">|</span>
              <span className="font-medium text-zinc-600">{selectedAreaLabel}</span>
              <ChevronDown
                className={`h-4 w-4 text-[#E11D48] transition-transform ${
                  areaMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {areaMenuOpen && (
              <div className="absolute top-full left-0 z-40 mt-2 w-76 overflow-hidden rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() => handleAutoDetectLocation(true)}
                  disabled={detectingLocation}
                  className="mb-1 flex w-full items-center gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-left text-xs font-bold text-[#E11D48] transition hover:bg-rose-100 disabled:opacity-60"
                >
                  <LocateFixed
                    className={`h-4 w-4 shrink-0 ${
                      detectingLocation ? "animate-spin" : ""
                    }`}
                  />
                  <span>
                    {detectingLocation
                      ? t.detectingLoc
                      : t.useLiveGps}
                  </span>
                </button>
                {locationDetectNote && (
                  <p
                    className={`px-3 py-1.5 text-[11px] font-medium ${
                      isLiveLocation ? "text-emerald-700" : "text-amber-700"
                    }`}
                  >
                    {locationDetectNote}
                  </p>
                )}
                <p className="px-3 py-2 text-[11px] font-bold tracking-wider text-zinc-400 uppercase">
                  {t.selectAddress}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    selectArea("all", { manual: true });
                    setAreaMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                    selectedArea === "all"
                      ? "bg-rose-50 text-[#E11D48]"
                      : "text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    <span>{t.allAreas}</span>
                  </span>
                  {selectedArea === "all" && <Check className="h-4 w-4" />}
                </button>
                {areas.map((area) => {
                  const active = selectedArea === area.slug;
                  const isNearest = liveNearestSlug === area.slug;
                  return (
                    <button
                      key={area.slug}
                      type="button"
                      onClick={() => {
                        selectArea(area.slug, { manual: true });
                        setAreaMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                        active
                          ? "bg-rose-50 text-[#E11D48]"
                          : "text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <MapPin className="h-4 w-4" />
                        <span>{area.name}</span>
                        {isNearest && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            {t.nearestTag}
                          </span>
                        )}
                      </span>
                      {active && <Check className="h-4 w-4" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Mobile Location Icon, Log in, Sign up (when logged out), Language, Account Icon Dropdown */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            {/* Mobile Header Quick Location Icon */}
            <button
              type="button"
              onClick={() => setMobileLocationSheetOpen(true)}
              aria-label={`Delivery location: ${selectedAreaLabel}`}
              title={`Location: ${selectedAreaLabel}`}
              className={`relative flex h-8 w-8 items-center justify-center rounded-full border transition active:scale-95 md:hidden ${
                isLiveLocation
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-rose-200 bg-rose-50 text-[#E11D48]"
              }`}
            >
              {detectingLocation ? (
                <LocateFixed className="h-4 w-4 animate-spin text-[#E11D48]" strokeWidth={2.2} />
              ) : (
                <MapPin className="h-4 w-4" strokeWidth={2.2} />
              )}
              {isLiveLocation && !detectingLocation && (
                <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                </span>
              )}
            </button>
            {!customerUser && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setAuthStep("welcome");
                    setAuthError(null);
                    setAuthModalOpen(true);
                  }}
                  className="inline-flex rounded-lg border border-zinc-300 bg-white px-2 py-1 text-[11px] font-semibold text-zinc-800 transition hover:bg-zinc-50 sm:px-4 sm:py-1.5 sm:text-sm"
                >
                  {t.login}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signup");
                    setAuthStep("welcome");
                    setAuthError(null);
                    setAuthModalOpen(true);
                  }}
                  className="inline-flex rounded-lg bg-[#E11D48] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#BE123C] sm:px-4 sm:py-1.5 sm:text-sm"
                >
                  <span className="lg:hidden">Join</span>
                  <span className="hidden lg:inline">{t.signup}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === "en" ? "ur" : "en"))}
              className="flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-zinc-800 transition hover:bg-zinc-100 sm:gap-1.5 sm:px-2 sm:py-1.5 sm:text-sm"
              aria-label="Toggle language"
            >
              <Globe className="h-3.5 w-3.5 text-zinc-700 sm:h-4 sm:w-4" strokeWidth={2} />
              <span>{t.langCode}</span>
              <ChevronDown className="hidden h-3.5 w-3.5 text-[#E11D48] sm:inline sm:h-4 sm:w-4" strokeWidth={2.5} />
            </button>

            <div ref={userDropdownRef} className="relative">
              <button
                type="button"
                aria-label="Account"
                aria-expanded={customerUser ? userMenuOpen : undefined}
                onClick={() => {
                  if (customerUser) {
                    setUserMenuOpen((prev) => !prev);
                  } else {
                    setAuthMode("login");
                    setAuthStep("welcome");
                    setAuthError(null);
                    setAuthModalOpen(true);
                  }
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-50 text-[#E11D48] transition hover:bg-rose-100 sm:h-9 sm:w-9"
              >
                <User className="h-4 w-4 sm:h-4.5 sm:w-4.5" strokeWidth={2.2} />
              </button>

              {customerUser && userMenuOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-56 overflow-hidden rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl">
                  <div className="border-b border-zinc-100 px-3 py-2">
                    <p className="truncate text-xs font-extrabold text-zinc-900">
                      {customerUser.name}
                    </p>
                    <p className="truncate text-[11px] text-zinc-500">
                      {customerUser.phone}
                    </p>
                  </div>

                  <Link
                    href="/profile"
                    onClick={() => setUserMenuOpen(false)}
                    className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50"
                  >
                    <User className="h-4 w-4 text-[#E11D48]" />
                    <span>My Profile</span>
                  </Link>

                  {referralEnabled && (
                    <Link
                      href="/referral"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50"
                    >
                      <span className="flex items-center gap-2.5">
                        <Gift className="h-4 w-4 text-[#E11D48]" />
                        <span>Refer &amp; Earn</span>
                      </span>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        Rs. 150
                      </span>
                    </Link>
                  )}

                  <Link
                    href="/profile#orders"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50"
                  >
                    <span className="flex items-center gap-2.5">
                      <ShoppingBag className="h-4 w-4 text-[#E11D48]" />
                      <span>Order History</span>
                    </span>
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-[#E11D48]">
                      {pastOrders.length}
                    </span>
                  </Link>

                  <div className="my-1 border-t border-zinc-100" />

                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      void handleCustomerLogout();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#E11D48] transition hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Logout</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sleek App-Style Mobile Delivery Location Bar */}
        <div className="border-t border-zinc-100 bg-gradient-to-r from-rose-50/60 via-white to-amber-50/40 px-3 py-2 md:hidden">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileLocationSheetOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-0.5 text-left transition active:opacity-80"
            >
              <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E11D48] text-white shadow-xs">
                <MapPin className="h-4 w-4" strokeWidth={2.3} />
                {isLiveLocation && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-white" />
                  </span>
                )}
              </span>

              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 text-[10px] font-bold leading-tight">
                  {detectingLocation ? (
                    <span className="text-[#E11D48]">{t.detectingLoc}</span>
                  ) : isLiveLocation ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      {t.liveLocation}
                    </span>
                  ) : (
                    <span className="text-zinc-500">{t.deliveringTo}</span>
                  )}
                </span>
                <span className="mt-0.5 flex items-center gap-1 text-[13px] font-extrabold leading-tight text-zinc-900">
                  <span className="truncate">{selectedAreaLabel}</span>
                  {isLiveLocation &&
                    liveDistanceKm !== null &&
                    liveDistanceKm <= 35 &&
                    selectedArea !== "all" && (
                      <span className="shrink-0 text-[11px] font-semibold text-zinc-500">
                        • ~{liveDistanceKm} km
                      </span>
                    )}
                  <ChevronDown
                    className="h-3.5 w-3.5 shrink-0 text-[#E11D48]"
                    strokeWidth={2.5}
                  />
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleAutoDetectLocation(false)}
              disabled={detectingLocation}
              aria-label="Auto-detect live location"
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-bold shadow-2xs transition active:scale-95 disabled:opacity-60 ${
                isLiveLocation
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-rose-200 bg-white text-[#E11D48] hover:bg-rose-50"
              }`}
            >
              <LocateFixed
                className={`h-3.5 w-3.5 ${detectingLocation ? "animate-spin" : ""}`}
                strokeWidth={2.2}
              />
              <span>
                {detectingLocation ? "..." : isLiveLocation ? "Live" : "Auto"}
              </span>
            </button>
          </div>

          {locationDetectNote && !isLiveLocation && (
            <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/90 px-2.5 py-1 text-[11px] font-medium text-amber-800">
              <span className="leading-snug">{locationDetectNote}</span>
              <button
                type="button"
                onClick={() => setLocationDetectNote(null)}
                aria-label="Dismiss location notice"
                className="shrink-0 rounded p-0.5 text-amber-700 hover:bg-amber-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Compact Desktop Hero Section with Blended Right-Side Image */}
      <section className="relative hidden border-b border-rose-100/80 bg-gradient-to-br from-[#FFF5F7] via-[#FFFFFF] to-[#FFF9F0] md:block">
        {/* Right-Side Background Image */}
        <div
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-[62%] overflow-hidden md:block lg:w-[56%]"
          aria-hidden="true"
        >
          <Image
            src="/categories/karahi.jpg"
            alt=""
            fill
            priority
            className="object-cover object-center opacity-90"
          />
          {/* Soft Blur + Smooth Gradient Fade behind "Find Food" & Left Content */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#FFFDF9] via-[#FFFDF9]/80 to-[#FFFDF9]/10" />
          <div className="absolute inset-y-0 left-0 w-1/2 backdrop-blur-[3px]" />
        </div>

        {/* Mobile Subtle Background Tint */}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#FFF5F5] via-[#FFFDF9] to-[#FEF3C7]/45 md:hidden"
          aria-hidden="true"
        />

        <div className="relative z-10 mx-auto max-w-6xl px-4 py-7 sm:py-11">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50/90 px-3 py-1 text-[11px] font-bold text-[#B45309] shadow-2xs">
              <Flame className="h-3.5 w-3.5 text-[#E11D48]" />
              {t.heroBadge}
            </span>

            <h1 className="mt-3 tracking-tight text-zinc-900">
              <span className="text-lg font-bold text-zinc-700 sm:text-2xl">
                {t.heroTitlePrefix}
              </span>{" "}
              <span className="bg-gradient-to-r from-[#E11D48] to-[#F59E0B] bg-clip-text text-4xl font-extrabold text-transparent sm:text-5xl lg:text-[54px] lg:leading-[1.1]">
                {t.heroTitleBrand}
              </span>
            </h1>

            <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-600 sm:text-base">
              {t.heroSubtitle}
            </p>

            {/* Elevated Search Bar with Frosted Glass Backdrop + Instant Live Dish Dropdown */}
            <div ref={searchBoxRef} className="relative mt-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearchFocused(false);
                  document
                    .getElementById("restaurants-list")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
                className="flex flex-col gap-2 rounded-2xl border border-zinc-200/90 bg-white/95 p-1.5 shadow-lg backdrop-blur-sm sm:flex-row sm:items-center"
              >
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                    strokeWidth={2}
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setShowAllMatchedDishes(false);
                      setSearchFocused(true);
                    }}
                    placeholder={t.searchPlaceholder}
                    maxLength={80}
                    className="w-full rounded-xl bg-transparent py-2.5 pr-3 pl-10 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
                >
                  {t.findFood}
                </button>
              </form>

              {/* Instant Live Dish Suggestions Dropdown */}
              {searchFocused && matchingDishes.length > 0 && (
                <div className="absolute right-0 left-0 z-30 mt-2 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/80 px-3.5 py-2">
                    <span className="text-[11px] font-extrabold text-zinc-600">
                      Matching Dishes ({matchingDishes.length}) — Tap to Order
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchFocused(false);
                        document
                          .getElementById("matching-dishes-section")
                          ?.scrollIntoView({ behavior: "smooth" });
                      }}
                      className="text-[11px] font-bold text-[#E11D48] hover:underline"
                    >
                      View all →
                    </button>
                  </div>

                  <div className="max-h-72 divide-y divide-zinc-100 overflow-y-auto">
                    {matchingDishes.slice(0, 6).map(({ dish, isOpen }) => {
                      const imgSrc =
                        dish.imageUrl ?? getRestaurantCoverImage([dish.category]);
                      return (
                        <Link
                          key={`dd-${dish.id}`}
                          href={`/restaurants/${dish.areaSlug}/${dish.restaurantSlug}?mode=${fulfillmentMode}&item=${encodeURIComponent(dish.id)}`}
                          onClick={() => setSearchFocused(false)}
                          className="flex items-center gap-3 px-3.5 py-2.5 transition hover:bg-rose-50/50"
                        >
                          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-zinc-100">
                            <Image
                              src={imgSrc}
                              alt={dish.name}
                              width={44}
                              height={44}
                              unoptimized={
                                imgSrc.startsWith("data:") ||
                                imgSrc.startsWith("/api/media/")
                              }
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-xs font-extrabold text-zinc-900 sm:text-sm">
                                {dish.name}
                              </p>
                              {dish.isDeal && (
                                <span className="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-extrabold text-[#E11D48] uppercase">
                                  Deal
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11px] font-medium text-zinc-500">
                              {dish.restaurantName} • {dish.areaName}
                              {!isOpen && " • Closed"}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-xs font-extrabold text-[#E11D48]">
                              {dish.hasVariants ? "From " : ""}Rs.{" "}
                              {dish.pricePkr.toLocaleString()}
                            </p>
                            <span className="text-[10px] font-bold text-zinc-400">
                              Order →
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Popular Dish Chips */}
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-zinc-500">Popular:</span>
              {["Pizza", "Burger", "Shawarma", "Nuggets", "Biryani"].map((dish) => (
                <button
                  key={dish}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(dish);
                    document
                      .getElementById("restaurants-list")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="rounded-full border border-zinc-200 bg-white/90 px-2.5 py-1 font-semibold text-zinc-700 backdrop-blur-xs transition hover:border-[#E11D48] hover:text-[#E11D48]"
                >
                  {dish}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CURVED WHITE APP SHEET RISING OVER MOBILE HERO */}
      <div className="relative z-10 -mt-5 rounded-t-[26px] bg-white pt-4 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] md:mt-0 md:rounded-none md:pt-0 md:shadow-none">
        {/* Mobile Quick Service / Filter Rich App Icons Strip */}
        <section className="mx-auto max-w-6xl px-3 pt-1 pb-2 md:hidden">
          <div className="no-scrollbar -mx-3 flex items-start gap-3 overflow-x-auto px-4 pt-1 pb-1.5">
            {[
              {
                id: "deals" as const,
                label: "Offers",
                icon: BadgePercent,
                grad: "from-[#FF2E63] to-[#E11D48] shadow-rose-500/25",
                active: smartFilter === "deals",
                badge: null as number | null,
                onClick: () =>
                  setSmartFilter((prev) => (prev === "deals" ? "all" : "deals")),
              },
              {
                id: "favorites" as const,
                label: "Favourites",
                icon: Heart,
                grad: "from-[#F43F5E] to-[#BE123C] shadow-pink-500/25",
                active: smartFilter === "favorites",
                badge: favoriteIds.length > 0 ? favoriteIds.length : null,
                onClick: () =>
                  setSmartFilter((prev) =>
                    prev === "favorites" ? "all" : "favorites"
                  ),
              },
              {
                id: "free_delivery" as const,
                label: "Free Delivery",
                icon: Bike,
                grad: "from-emerald-500 to-teal-600 shadow-emerald-500/25",
                active: smartFilter === "free_delivery",
                badge: null as number | null,
                onClick: () =>
                  setSmartFilter((prev) =>
                    prev === "free_delivery" ? "all" : "free_delivery"
                  ),
              },
              {
                id: "open" as const,
                label: "Open Now",
                icon: Clock,
                grad: "from-green-500 to-emerald-600 shadow-green-500/25",
                active: smartFilter === "open",
                badge: null as number | null,
                onClick: () =>
                  setSmartFilter((prev) => (prev === "open" ? "all" : "open")),
              },
              {
                id: "under_500" as const,
                label: "Under 500",
                icon: Flame,
                grad: "from-amber-500 to-orange-500 shadow-amber-500/25",
                active: smartFilter === "under_500",
                badge: null as number | null,
                onClick: () =>
                  setSmartFilter((prev) =>
                    prev === "under_500" ? "all" : "under_500"
                  ),
              },
              {
                id: "pickup" as const,
                label: "Pick-up",
                icon: Store,
                grad: "from-indigo-500 to-violet-600 shadow-indigo-500/25",
                active: fulfillmentMode === "pickup",
                badge: null as number | null,
                onClick: () =>
                  setFulfillmentMode((prev) =>
                    prev === "pickup" ? "delivery" : "pickup"
                  ),
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="flex w-[66px] shrink-0 flex-col items-center gap-1.5 text-center transition active:scale-95"
                >
                  <span
                    className={`relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-md transition ${
                      item.grad
                    } ${
                      item.active ? "ring-2 ring-zinc-900 ring-offset-2" : ""
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 ${
                        item.id === "favorites" ? "fill-white" : ""
                      }`}
                      strokeWidth={2.3}
                    />
                    {item.badge !== null && (
                      <span className="absolute -top-1 -right-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-extrabold text-zinc-900 ring-2 ring-white">
                        {item.badge}
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[11px] font-bold leading-tight ${
                      item.active ? "text-[#E11D48]" : "text-zinc-800"
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* What are you craving? Category Section + Delivery / Pick-up Filter */}
        <section className="mx-auto max-w-6xl px-3 pt-2 pb-2 sm:px-4 md:pt-8">
          <div className="hidden flex-col gap-3 sm:flex-row sm:items-center sm:justify-between md:flex">
            <h2 className="text-lg font-extrabold tracking-tight text-zinc-900 sm:text-2xl">
              {t.cravingTitle}
            </h2>

            <div
              className="inline-flex rounded-full border border-zinc-200 bg-zinc-100 p-1"
              role="group"
              aria-label="Order fulfillment filter"
            >
              <button
                type="button"
                onClick={() => setFulfillmentMode("delivery")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  fulfillmentMode === "delivery"
                    ? "bg-[#E11D48] text-white shadow-xs"
                    : "text-zinc-700 hover:text-zinc-900"
                }`}
              >
                <Bike className="h-3.5 w-3.5" />
                <span>Delivery</span>
              </button>
              <button
                type="button"
                onClick={() => setFulfillmentMode("pickup")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  fulfillmentMode === "pickup"
                    ? "bg-[#E11D48] text-white shadow-xs"
                    : "text-zinc-700 hover:text-zinc-900"
                }`}
              >
                <Store className="h-3.5 w-3.5" />
                <span>Pick-up</span>
              </button>
            </div>
          </div>

          {/* Generous padding prevents top & left ring clipping on the first "All" category tile */}
          <div className="no-scrollbar -mx-3 mt-1 flex gap-3 overflow-x-auto px-4 pt-2 pb-2 md:mx-0 md:mt-4 md:flex-wrap md:gap-4 md:overflow-visible md:px-0 md:pt-1">
            {CATEGORIES.map((category) => {
              const active = selectedCategory === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(category.id);
                    if (category.id !== "All") {
                      document
                        .getElementById("restaurants-list")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }
                  }}
                  className="group flex w-[72px] shrink-0 flex-col items-center text-center focus:outline-none md:w-24"
                >
                  <div
                    className={`w-full overflow-hidden rounded-2xl bg-[#F5F5F5] transition ${
                      active
                        ? "ring-2 ring-[#E11D48] ring-offset-2"
                        : "hover:shadow-md"
                    }`}
                  >
                    <Image
                      src={category.image}
                      alt={category.label}
                      width={160}
                      height={160}
                      className="aspect-square w-full rounded-2xl object-cover transition duration-200 group-hover:scale-105"
                    />
                  </div>
                  <span
                    className={`mt-1.5 text-[11.5px] font-bold md:text-[13px] ${
                      active
                        ? "text-[#E11D48] underline underline-offset-4"
                        : "text-zinc-800"
                    }`}
                  >
                    {category.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Real-Time Customer Welcome ("Let's Order!") & 24h Location Craving Alert */}
      <CustomerCravingNotifier
        isLoggedIn={Boolean(customerUser)}
        selectedArea={selectedArea}
        onSelectArea={(slug) => setSelectedArea(slug)}
      />

      {/* Admin-Managed Flash Deals / Promotional Home Banner Slider */}
      <HomeBannerSlider
        banners={initialBanners}
        selectedArea={selectedArea}
        referralEnabled={referralEnabled}
        onReferralClick={() => {
          window.location.assign("/referral");
        }}
      />

      {/* Main Restaurants & Direct Dish Search Results Section */}
      <main id="restaurants-list" className="mx-auto max-w-6xl px-4 py-6">
        {/* Direct Matching Dishes Grid (when searching "Crown Crust", "Zinger", "Deal", etc.) */}
        {matchingDishes.length > 0 && (
          <section
            id="matching-dishes-section"
            className="mb-7 rounded-2xl border border-rose-100 bg-rose-50/30 p-3.5 sm:p-5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-base font-extrabold tracking-tight text-zinc-900 sm:text-xl">
                  Matching Dishes for &ldquo;{searchQuery.trim()}&rdquo;
                </h2>
                <span className="shrink-0 rounded-full bg-[#E11D48] px-2.5 py-0.5 text-xs font-extrabold text-white">
                  {matchingDishes.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-600 hover:border-rose-200 hover:text-[#E11D48]"
              >
                <span>Clear search</span>
                <X className="h-3 w-3" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 md:grid-cols-3 lg:grid-cols-4">
              {(showAllMatchedDishes
                ? matchingDishes.slice(0, 24)
                : matchingDishes.slice(0, 8)
              ).map(({ dish, isOpen, deliveryTimeMins }) => {
                const imgSrc =
                  dish.imageUrl ?? getRestaurantCoverImage([dish.category]);
                return (
                  <Link
                    key={`dish-${dish.id}`}
                    href={`/restaurants/${dish.areaSlug}/${dish.restaurantSlug}?mode=${fulfillmentMode}&item=${encodeURIComponent(dish.id)}`}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-2xs transition hover:border-rose-300 hover:shadow-md"
                  >
                    <div className="relative h-24 w-full overflow-hidden bg-zinc-100 sm:h-32">
                      <Image
                        src={imgSrc}
                        alt={dish.name}
                        width={280}
                        height={180}
                        unoptimized={
                          imgSrc.startsWith("data:") ||
                          imgSrc.startsWith("/api/media/")
                        }
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      {dish.isDeal && (
                        <span className="absolute top-2 left-2 rounded-full bg-[#E11D48] px-2 py-0.5 text-[9px] font-extrabold text-white shadow-xs uppercase">
                          Deal
                        </span>
                      )}
                      {!isOpen && (
                        <span className="absolute top-2 right-2 rounded-full bg-black/75 px-2 py-0.5 text-[9px] font-bold text-white">
                          Closed
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col p-2.5 sm:p-3">
                      <h3 className="line-clamp-2 text-xs font-extrabold leading-snug text-zinc-900 sm:text-sm">
                        {dish.name}
                      </h3>
                      <p className="mt-0.5 truncate text-[10.5px] font-medium text-zinc-500 sm:text-[11px]">
                        {dish.restaurantName} • {deliveryTimeMins}m
                      </p>

                      <div className="mt-auto flex items-center justify-between gap-1 pt-2">
                        <span className="truncate text-xs font-extrabold text-[#E11D48] sm:text-sm">
                          {dish.hasVariants ? "From " : ""}Rs.{" "}
                          {dish.pricePkr.toLocaleString()}
                        </span>
                        <span className="shrink-0 rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-extrabold text-[#E11D48] transition group-hover:bg-[#E11D48] group-hover:text-white sm:text-[11px]">
                          Order →
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>

            {matchingDishes.length > 8 && (
              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={() => setShowAllMatchedDishes((prev) => !prev)}
                  className="rounded-xl border border-rose-200 bg-white px-4 py-1.5 text-xs font-bold text-[#E11D48] transition hover:bg-rose-50"
                >
                  {showAllMatchedDishes
                    ? "Show Fewer Dishes"
                    : `Show More Matching Dishes (${Math.min(matchingDishes.length, 24)} of ${matchingDishes.length})`}
                </button>
              </div>
            )}
          </section>
        )}

        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
              {selectedCategory !== "All"
                ? `${selectedCategory} Restaurants`
                : t.allRestaurantsTitle}
            </h2>
            <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-600">
              {filteredRestaurants.length}
            </span>
            {selectedCategory !== "All" && (
              <button
                type="button"
                onClick={() => setSelectedCategory("All")}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-[#E11D48] hover:bg-rose-100"
              >
                <span>{selectedCategory}</span>
                <X className="h-3 w-3" />
              </button>
            )}
            {smartFilter !== "all" && (
              <button
                type="button"
                onClick={() => setSmartFilter("all")}
                className="hidden items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-[#E11D48] hover:bg-rose-100 sm:inline-flex"
              >
                <span>
                  {smartFilter === "open"
                    ? "Open Now"
                    : smartFilter === "free_delivery"
                    ? "Free Delivery"
                    : smartFilter === "fastest"
                    ? "Fastest"
                    : smartFilter === "top_rated"
                    ? "Top Rated 4.5+"
                    : smartFilter === "under_500"
                    ? "Under Rs. 500"
                    : smartFilter === "favorites"
                    ? "Favourites"
                    : "Deals Only"}
                </span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFilterDrawerOpen(true)}
            aria-label="Open restaurant filters"
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold shadow-2xs transition active:scale-95 ${
              smartFilter !== "all"
                ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                : "border-zinc-200 bg-white text-zinc-800 hover:border-rose-200 hover:bg-rose-50/50"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#E11D48]" />
            <span>Filter</span>
            {smartFilter !== "all" && (
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#E11D48] text-[10px] font-extrabold text-white">
                1
              </span>
            )}
          </button>
        </div>

        {filteredRestaurants.length === 0 ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
            <p>{t.noResults}</p>
            {(smartFilter !== "all" || selectedCategory !== "All" || searchQuery.trim() !== "") && (
              <button
                type="button"
                onClick={() => {
                  setSmartFilter("all");
                  setSelectedCategory("All");
                  setSearchQuery("");
                }}
                className="mt-3 rounded-xl bg-[#E11D48] px-4 py-2 text-xs font-bold text-white hover:bg-[#BE123C]"
              >
                Show All Restaurants
              </button>
            )}
          </div>
        ) : (
          <section>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {filteredRestaurants.map((restaurant) => (
                <RestaurantCard
                  key={`all-${restaurant.id}`}
                  restaurant={restaurant}
                  sponsoredLabel={t.sponsored}
                  minsLabel={t.mins}
                  codLabel={t.codBadge}
                  fulfillmentMode={fulfillmentMode}
                  isFavorite={favoriteIds.includes(restaurant.id)}
                  onToggleFavorite={handleToggleFavorite}
                />
              ))}
            </div>
          </section>
        )}
      </main>

      {/* New Landing Section: How Khaofox Works + Partner CTA (Hidden on Mobile) */}
      <section className="mx-auto mt-6 hidden max-w-6xl px-4 md:block">
        <div className="rounded-3xl border border-rose-100 bg-gradient-to-br from-rose-50/70 via-white to-amber-50/60 p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-[11px] font-bold text-[#E11D48]">
                <Flame className="h-3.5 w-3.5" />
                Dil Se, Ghar Tak
              </span>
              <h2 className="mt-2 text-xl font-extrabold tracking-tight text-zinc-900 sm:text-2xl">
                How Khaofox Works
              </h2>
              <p className="mt-1 text-xs text-zinc-600 sm:text-sm">
                Fresh food from Sohawa, Gujar Khan, Dhok Amb, Jhelum, Chakwal &amp; Dina&apos;s best local kitchens —
                direct to your doorstep.
              </p>
            </div>
            <Link
              href="/partner/register"
              className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#E11D48] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#BE123C]"
            >
              Join as Restaurant (2 Months Free) →
            </Link>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-sm font-extrabold text-[#E11D48]">
                1
              </span>
              <h3 className="mt-3 text-sm font-bold text-zinc-900">
                Choose Your City &amp; Craving
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                Auto-detect Sohawa, Gujar Khan, Dhok Amb, Jhelum, Chakwal, or Dina and browse Pizza,
                Burgers, Shawarma, Nuggets, Biryani, and local combo deals.
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-sm font-extrabold text-[#B45309]">
                2
              </span>
              <h3 className="mt-3 text-sm font-bold text-zinc-900">
                Customize &amp; Order Direct
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                Pick toppings, sauces, or apply a restaurant promo code — your
                order goes straight to the kitchen in real time.
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-sm font-extrabold text-emerald-700">
                3
              </span>
              <h3 className="mt-3 text-sm font-bold text-zinc-900">
                Pay Cash on Delivery
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                Track every step live from kitchen to doorstep and pay Cash on
                Delivery or pick up directly from the restaurant.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Spacious, Clean Modern Footer */}
      <footer className="mt-12 border-t border-zinc-200/90 bg-zinc-50/70 pt-10 pb-28 sm:mt-14 md:pb-12">
        <div className="mx-auto max-w-6xl px-5 sm:px-6">
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:gap-10 lg:grid-cols-4">
            <div className="col-span-2 lg:col-span-1">
              <Link href="/" className="inline-flex items-center">
                <Image
                  src="/khaofox-logo.png"
                  alt="Khaofox"
                  width={150}
                  height={47}
                  className="h-10 w-auto object-contain"
                />
              </Link>
              <p className="mt-2 text-xs font-medium text-zinc-500">
                {t.tagline}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                {t.footerAbout}
              </p>
              <FooterInstallAppButton />
            </div>

            <div>
              <h3 className="text-xs font-semibold tracking-wider text-zinc-900 uppercase">
                {t.footerCities}
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-zinc-600">
                {areas.map((area) => (
                  <li key={area.slug}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedArea(area.slug);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="transition hover:text-[#E11D48]"
                    >
                      {area.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold tracking-wider text-zinc-900 uppercase">
                {t.footerPartner}
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-zinc-600">
                <li>
                  <Link
                    href="/partner/register"
                    className="font-semibold text-[#E11D48] transition hover:underline"
                  >
                    {t.footerPartnerLink}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/partner/login"
                    className="transition hover:text-[#E11D48]"
                  >
                    {t.footerPartnerLogin}
                  </Link>
                </li>
                <li>
                  <span className="text-zinc-500">{t.footerSponsorLink}</span>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold tracking-wider text-zinc-900 uppercase">
                Company &amp; Help
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-zinc-600">
                <li>
                  <Link
                    href="/track"
                    className="font-semibold text-[#E11D48] transition hover:underline"
                  >
                    Track Order
                  </Link>
                </li>
                <li>
                  <Link href="/about" className="transition hover:text-[#E11D48]">
                    About Us
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="transition hover:text-[#E11D48]">
                    Contact Us
                  </Link>
                </li>
                <li>
                  <Link href="/faq" className="transition hover:text-[#E11D48]">
                    FAQ
                  </Link>
                </li>
                <li>
                  <Link
                    href="/privacy-policy"
                    className="transition hover:text-[#E11D48]"
                  >
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="transition hover:text-[#E11D48]">
                    Terms &amp; Conditions
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-zinc-100 pt-5 text-xs text-zinc-400 sm:flex-row">
            <span>© {new Date().getFullYear()} Khaofox. {t.footerRights}</span>
            <span>{t.tagline}</span>
          </div>
        </div>
      </footer>

      {/* Beautiful Multi-Step Customer Login & Sign Up Popup Modal (Google Only, No Apple/Facebook) */}
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setAuthModalOpen(false)}
        >
          <div
            className={`relative w-full overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl ${
              authStep === "welcome" ? "max-w-3xl" : "max-w-md"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* STEP 1: WELCOME SPLIT CARD (Only Google Login, No Apple/Facebook) */}
            {authStep === "welcome" && (
              <div className="grid md:grid-cols-12">
                {/* Left Brand Showcase Panel with Real Food Photo */}
                <div className="hidden flex-col justify-between bg-[#27272A] p-7 text-white md:col-span-5 md:flex">
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-3 py-1.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E11D48] text-white">
                        <Bike className="h-4 w-4" />
                      </span>
                      <span className="text-base font-extrabold tracking-tight">
                        khaofox
                      </span>
                    </div>

                    <div className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 shadow-lg">
                      <Image
                        src="/categories/karahi.jpg"
                        alt="Fresh local food on Khaofox"
                        width={320}
                        height={220}
                        className="h-44 w-full object-cover"
                      />
                      <div className="p-3.5 text-center">
                        <p className="text-sm font-extrabold text-white">
                          Dil Se, Ghar Tak
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-300">
                          Fresh local food delivered straight to your doorstep.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                      <span>4.8+ Local Kitchens • Cash on Delivery</span>
                    </div>
                    <p className="mt-1.5 text-base font-extrabold leading-snug">
                      Order in <span className="text-[#FF4D94]">30 seconds</span>{" "}
                      with saved address
                    </p>
                  </div>
                </div>

                {/* Right Welcome Actions */}
                <div className="relative p-6 sm:p-8 md:col-span-7">
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(false)}
                    aria-label="Close modal"
                    className="absolute top-4 right-4 rounded-full border border-zinc-200 p-1.5 text-zinc-600 transition hover:bg-zinc-100"
                  >
                    <X className="h-4 w-4" />
                  </button>

                  <div className="mb-3 flex items-center md:hidden">
                    <Image
                      src="/khaofox-logo.png"
                      alt="Khaofox"
                      width={126}
                      height={38}
                      className="h-8 w-auto object-contain"
                    />
                  </div>
                  <h2 className="text-2xl font-extrabold tracking-tight text-zinc-900">
                    Welcome to Khaofox!
                  </h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Sign up or log in with WhatsApp or Email to continue
                  </p>

                  {/* WhatsApp (Official Logo) + Password/Email Login — No Google Login */}
                  <div className="mt-6 space-y-3">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError(null);
                        setOtpCode("");
                        setDevOtpHint(null);
                        setAuthStep("whatsapp_phone");
                      }}
                      className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#25D366] px-4 py-3 text-sm font-extrabold text-white shadow-md shadow-emerald-500/20 transition hover:bg-[#1EBE5D] active:scale-[0.99]"
                    >
                      <svg
                        viewBox="0 0 32 32"
                        className="h-5 w-5 shrink-0"
                        aria-hidden="true"
                      >
                        <path
                          fill="#FFFFFF"
                          d="M16 3C8.82 3 3 8.82 3 16c0 2.31.61 4.56 1.77 6.54L3 29l6.65-1.74A12.93 12.93 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3Zm0 23.62a10.6 10.6 0 0 1-5.41-1.48l-.39-.23-3.95 1.03 1.05-3.85-.25-.4A10.56 10.56 0 0 1 5.38 16c0-5.86 4.76-10.62 10.62-10.62S26.62 10.14 26.62 16 21.86 26.62 16 26.62Z"
                        />
                        <path
                          fill="#FFFFFF"
                          d="M21.85 18.88c-.32-.16-1.9-.94-2.19-1.04-.29-.11-.51-.16-.72.16-.21.32-.83 1.04-1.02 1.26-.19.21-.37.24-.69.08-.32-.16-1.36-.5-2.59-1.6-.96-.85-1.6-1.91-1.79-2.23-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.74-.99-2.38-.26-.62-.53-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.1-1.12 2.68s1.15 3.11 1.31 3.33c.16.21 2.27 3.47 5.5 4.86.77.33 1.37.53 1.84.68.77.25 1.48.21 2.04.13.62-.09 1.9-.78 2.17-1.53.27-.75.27-1.39.19-1.53-.08-.13-.29-.21-.61-.37Z"
                        />
                      </svg>
                      <span>Continue with WhatsApp</span>
                    </button>

                    {authError && (
                      <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-[#B45309]">
                        {authError}
                      </p>
                    )}

                    <div className="flex items-center gap-3 py-1">
                      <span className="h-px flex-1 bg-zinc-200" />
                      <span className="text-xs font-semibold text-zinc-400">
                        or use Password / Email
                      </span>
                      <span className="h-px flex-1 bg-zinc-200" />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode("login");
                        setAuthError(null);
                        setAuthStep("email");
                      }}
                      className="w-full rounded-2xl bg-[#E11D48] py-3 text-sm font-extrabold text-white shadow-sm shadow-rose-500/20 transition hover:bg-[#BE123C] active:scale-[0.99]"
                    >
                      Log in
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode("signup");
                        setAuthError(null);
                        setAuthStep("email");
                      }}
                      className="w-full rounded-2xl border-2 border-zinc-900 bg-white py-2.5 text-sm font-extrabold text-zinc-900 transition hover:bg-zinc-50 active:scale-[0.99]"
                    >
                      Create Account (Sign up)
                    </button>
                  </div>

                  <p className="mt-5 text-[11px] leading-relaxed text-zinc-500">
                    By signing up, you agree to Khaofox&apos;s{" "}
                    <span className="font-semibold text-[#E11D48]">
                      Terms and Conditions
                    </span>{" "}
                    and{" "}
                    <span className="font-semibold text-[#E11D48]">
                      Privacy Policy
                    </span>
                    .
                  </p>

                  <div className="mt-4 flex items-center justify-between rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-zinc-700">
                      <Store className="h-4 w-4 text-[#E11D48]" />
                      <span>Restaurant Partner?</span>
                    </span>
                    <div className="flex gap-2">
                      <Link
                        href="/partner/login"
                        className="font-bold text-zinc-700 hover:text-[#E11D48]"
                      >
                        Login
                      </Link>
                      <span className="text-zinc-300">|</span>
                      <Link
                        href="/partner/register"
                        className="font-bold text-[#E11D48] hover:underline"
                      >
                        Register
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: WHAT'S YOUR EMAIL? (Screenshot 1 Style) */}
            {authStep === "email" && (
              <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      setAuthStep("welcome");
                    }}
                    aria-label="Go back"
                    className="rounded-full p-1.5 text-zinc-700 transition hover:bg-zinc-100"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(false)}
                    aria-label="Close modal"
                    className="rounded-full border border-zinc-200 p-1.5 text-zinc-600 transition hover:bg-zinc-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Envelope @ Illustration */}
                <div className="mt-4">
                  <svg
                    viewBox="0 0 80 64"
                    className="h-16 w-20"
                    aria-hidden="true"
                  >
                    <ellipse cx="40" cy="34" rx="34" ry="26" fill="#FFE4E6" />
                    <path
                      d="M14 24l26 17 26-17v26H14V24z"
                      fill="#93C5FD"
                    />
                    <path
                      d="M14 24l26-14 26 14-26 17-26-17z"
                      fill="#E11D48"
                    />
                    <rect
                      x="22"
                      y="10"
                      width="36"
                      height="26"
                      rx="3"
                      fill="#EFF6FF"
                    />
                    <text
                      x="40"
                      y="27"
                      textAnchor="middle"
                      fontSize="16"
                      fontWeight="bold"
                      fill="#E11D48"
                    >
                      @
                    </text>
                    <path
                      d="M14 50l18-13M66 50L48 37"
                      stroke="#60A5FA"
                      strokeWidth="2"
                    />
                  </svg>
                </div>

                <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-zinc-900">
                  What&apos;s your email?
                </h2>
                <p className="mt-1 text-sm text-zinc-500">
                  We&apos;ll check if you have an account
                </p>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAuthError(null);
                    setAuthSubmitting(true);
                    try {
                      const res = await fetch("/api/customer/check-email", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ identifier: authEmail, email: authEmail }),
                      });
                      const data = (await res.json()) as {
                        exists?: boolean;
                        isPhone?: boolean;
                        hasCustomPassword?: boolean;
                        error?: string;
                      };
                      if (!res.ok) {
                        setAuthError(data.error ?? "Invalid email or phone number.");
                        return;
                      }
                      if (data.exists && data.hasCustomPassword) {
                        setAuthMode("login");
                        setAuthStep("login");
                      } else if (data.isPhone) {
                        // Phone user without password (or new phone) -> 1-time WhatsApp OTP
                        setAuthPhone(authEmail);
                        const otpRes = await fetch("/api/customer/otp/send", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            channel: "whatsapp",
                            target: authEmail,
                          }),
                        });
                        const otpData = (await otpRes.json()) as {
                          ok?: boolean;
                          error?: string;
                        };
                        if (!otpRes.ok || !otpData.ok) {
                          setAuthError(
                            otpData.error ?? "Could not send WhatsApp OTP."
                          );
                          return;
                        }
                        setOtpCode("");
                        setAuthStep("whatsapp_otp");
                      } else if (data.exists) {
                        setAuthMode("login");
                        setAuthStep("login");
                      } else {
                        // Send 4-digit Email Verification OTP before Signup
                        const otpRes = await fetch("/api/customer/otp/send", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            channel: "email",
                            target: authEmail,
                          }),
                        });
                        const otpData = (await otpRes.json()) as {
                          ok?: boolean;
                          devOtp?: string;
                          error?: string;
                        };
                        if (!otpRes.ok || !otpData.ok) {
                          setAuthError(
                            otpData.error ?? "Could not send verification code."
                          );
                          return;
                        }
                        setOtpCode("");
                        setDevOtpHint(otpData.devOtp ?? null);
                        setAuthMode("signup");
                        setAuthStep("email_otp");
                      }
                    } catch {
                      setAuthError("Network error. Please try again.");
                    } finally {
                      setAuthSubmitting(false);
                    }
                  }}
                  className="mt-5 space-y-4"
                >
                  <input
                    type="text"
                    required
                    autoFocus
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="WhatsApp number or Email"
                    className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-[#E11D48]"
                  />

                  {authError && (
                    <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={
                      authSubmitting ||
                      (!authEmail.includes("@") &&
                        authEmail.replace(/\D/g, "").length < 10)
                    }
                    className="w-full rounded-xl bg-[#E11D48] py-3 text-sm font-bold text-white transition hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-500"
                  >
                    {authSubmitting ? "Checking..." : "Continue"}
                  </button>
                </form>
              </div>
            )}

            {/* STEP 2B: VERIFY 4-DIGIT EMAIL OTP BEFORE SIGNUP */}
            {authStep === "email_otp" && (
              <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      setAuthStep("email");
                    }}
                    aria-label="Go back"
                    className="rounded-full p-1.5 text-zinc-700 transition hover:bg-zinc-100"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(false)}
                    aria-label="Close modal"
                    className="rounded-full border border-zinc-200 p-1.5 text-zinc-600 transition hover:bg-zinc-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-zinc-900">
                  Verify your email
                </h2>
                <p className="mt-1 text-sm text-zinc-500">
                  Enter the 4-digit code sent to{" "}
                  <strong className="text-zinc-800">{authEmail}</strong>
                </p>

                {devOtpHint && (
                  <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-[#B45309]">
                    Dev Verification Code:{" "}
                    <strong className="font-mono text-sm">{devOtpHint}</strong>
                  </p>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAuthError(null);
                    setAuthSubmitting(true);
                    try {
                      const res = await fetch("/api/customer/otp/verify", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          channel: "email",
                          target: authEmail,
                          code: otpCode,
                        }),
                      });
                      const data = (await res.json()) as {
                        verified?: boolean;
                        error?: string;
                      };
                      if (!res.ok || !data.verified) {
                        setAuthError(data.error ?? "Invalid 4-digit code.");
                        return;
                      }
                      setAuthStep("signup");
                    } catch {
                      setAuthError("Network error. Please try again.");
                    } finally {
                      setAuthSubmitting(false);
                    }
                  }}
                  className="mt-5 space-y-4"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    autoFocus
                    value={otpCode}
                    onChange={(e) =>
                      setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="4-digit code (e.g. 4821)"
                    className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.5em] text-zinc-900 outline-none focus:border-[#E11D48]"
                  />

                  {authError && (
                    <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authSubmitting || otpCode.length !== 4}
                    className="w-full rounded-xl bg-[#E11D48] py-3 text-sm font-bold text-white transition hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-500"
                  >
                    {authSubmitting ? "Verifying..." : "Verify & Continue"}
                  </button>
                </form>
              </div>
            )}

            {/* WHATSAPP STEP 1: ENTER WHATSAPP NUMBER */}
            {authStep === "whatsapp_phone" && (
              <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      setAuthStep("welcome");
                    }}
                    aria-label="Go back"
                    className="rounded-full p-1.5 text-zinc-700 transition hover:bg-zinc-100"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(false)}
                    aria-label="Close modal"
                    className="rounded-full border border-zinc-200 p-1.5 text-zinc-600 transition hover:bg-zinc-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#16A34A]">
                  <MessageCircle className="h-6 w-6" />
                </div>

                <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-zinc-900">
                  Continue with WhatsApp
                </h2>
                <p className="mt-1 text-sm text-zinc-500">
                  Existing users log in with Password (no OTP!). New users verify once via WhatsApp.
                </p>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAuthError(null);
                    setAuthSubmitting(true);
                    try {
                      // Check if user already has a password -> skip OTP completely!
                      const checkRes = await fetch("/api/customer/check-email", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ identifier: authPhone }),
                      });
                      const checkData = (await checkRes.json()) as {
                        exists?: boolean;
                        hasCustomPassword?: boolean;
                      };
                      if (checkRes.ok && checkData.exists && checkData.hasCustomPassword) {
                        setAuthEmail(authPhone);
                        setAuthPassword("");
                        setAuthMode("login");
                        setAuthStep("login");
                        return;
                      }

                      const res = await fetch("/api/customer/otp/send", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          channel: "whatsapp",
                          target: authPhone,
                        }),
                      });
                      const data = (await res.json()) as {
                        ok?: boolean;
                        error?: string;
                      };
                      if (!res.ok || !data.ok) {
                        setAuthError(
                          data.error ?? "Could not send WhatsApp OTP."
                        );
                        return;
                      }
                      setOtpCode("");
                      setAuthStep("whatsapp_otp");
                    } catch {
                      setAuthError("Network error. Please try again.");
                    } finally {
                      setAuthSubmitting(false);
                    }
                  }}
                  className="mt-5 space-y-4"
                >
                  <input
                    type="tel"
                    required
                    autoFocus
                    value={authPhone}
                    onChange={(e) => setAuthPhone(e.target.value)}
                    placeholder="03001234567"
                    className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-sm text-zinc-900 outline-none focus:border-[#16A34A]"
                  />

                  {authError && (
                    <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authSubmitting || authPhone.trim().length < 10}
                    className="w-full rounded-xl bg-[#16A34A] py-3 text-sm font-bold text-white transition hover:bg-[#15803D] disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-500"
                  >
                    {authSubmitting ? "Sending Code..." : "Send 4-Digit Code"}
                  </button>
                </form>
              </div>
            )}

            {/* WHATSAPP STEP 2: ENTER 4-DIGIT WHATSAPP OTP */}
            {authStep === "whatsapp_otp" && (
              <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      setAuthStep("whatsapp_phone");
                    }}
                    aria-label="Go back"
                    className="rounded-full p-1.5 text-zinc-700 transition hover:bg-zinc-100"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(false)}
                    aria-label="Close modal"
                    className="rounded-full border border-zinc-200 p-1.5 text-zinc-600 transition hover:bg-zinc-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-zinc-900">
                  Enter WhatsApp code
                </h2>
                <p className="mt-1 text-sm text-zinc-500">
                  Check your WhatsApp (<strong className="text-zinc-800">{authPhone}</strong>)
                  for the 4-digit code
                </p>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAuthError(null);
                    setAuthSubmitting(true);
                    try {
                      const res = await fetch("/api/customer/otp/verify", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          channel: "whatsapp",
                          target: authPhone,
                          code: otpCode,
                        }),
                      });
                      const data = (await res.json()) as {
                        verified?: boolean;
                        isNewCustomer?: boolean;
                        needsPasswordSetup?: boolean;
                        customer?: {
                          customerId: string;
                          name: string;
                          phone: string;
                          email: string;
                          defaultAddress: string | null;
                        };
                        error?: string;
                      };
                      if (!res.ok || !data.verified) {
                        setAuthError(data.error ?? "Invalid 4-digit code.");
                        return;
                      }
                      if (data.isNewCustomer) {
                        setAuthPassword("");
                        setAuthStep("whatsapp_profile");
                        return;
                      }
                      if (data.customer) {
                        setCustomerUser(data.customer);
                        const meRes = await fetch("/api/customer/me", {
                          cache: "no-store",
                        });
                        if (meRes.ok) {
                          const meData = (await meRes.json()) as {
                            orders?: CustomerPastOrder[];
                          };
                          setPastOrders(meData.orders ?? []);
                        }
                        if (data.needsPasswordSetup) {
                          setAuthPassword("");
                          setAuthStep("set_password");
                          return;
                        }
                        setAuthModalOpen(false);
                      }
                    } catch {
                      setAuthError("Network error. Please try again.");
                    } finally {
                      setAuthSubmitting(false);
                    }
                  }}
                  className="mt-5 space-y-4"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    autoFocus
                    value={otpCode}
                    onChange={(e) =>
                      setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="4-digit code"
                    className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.5em] text-zinc-900 outline-none focus:border-[#16A34A]"
                  />

                  {authError && (
                    <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authSubmitting || otpCode.length !== 4}
                    className="w-full rounded-xl bg-[#16A34A] py-3 text-sm font-bold text-white transition hover:bg-[#15803D] disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-500"
                  >
                    {authSubmitting ? "Verifying..." : "Verify & Log in"}
                  </button>
                </form>
              </div>
            )}

            {/* WHATSAPP STEP 3: NEW CUSTOMER NAME & ADDRESS */}
            {authStep === "whatsapp_profile" && (
              <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#16A34A]">
                    WhatsApp Verified
                  </span>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(false)}
                    aria-label="Close modal"
                    className="rounded-full border border-zinc-200 p-1.5 text-zinc-600 transition hover:bg-zinc-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-zinc-900">
                  Complete your profile
                </h2>
                <p className="mt-1 text-xs text-zinc-500">{authPhone}</p>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAuthError(null);
                    setAuthSubmitting(true);
                    try {
                      const res = await fetch("/api/customer/whatsapp-register", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          phone: authPhone,
                          name: authName,
                          password: authPassword,
                          defaultAddress: authAddress,
                          referralCode: referralEnabled
                            ? authReferralCode.trim()
                            : "",
                        }),
                      });
                      const data = (await res.json()) as {
                        ok?: boolean;
                        customer?: {
                          customerId: string;
                          name: string;
                          phone: string;
                          email: string;
                          defaultAddress: string | null;
                        };
                        error?: string;
                      };
                      if (!res.ok || !data.ok || !data.customer) {
                        setAuthError(
                          data.error ?? "Could not complete signup."
                        );
                        return;
                      }
                      setCustomerUser(data.customer);
                      setAuthModalOpen(false);
                    } catch {
                      setAuthError("Network error. Please try again.");
                    } finally {
                      setAuthSubmitting(false);
                    }
                  }}
                  className="mt-5 space-y-3"
                >
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder="e.g. Ali Raza"
                      className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#E11D48]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      Set Password (for future logins without OTP)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      maxLength={200}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#E11D48]"
                    />
                  </div>
                  {referralEnabled && (
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700">
                        Referral Code (Optional — Get Rs. 150 OFF)
                      </label>
                      <input
                        type="text"
                        maxLength={20}
                        value={authReferralCode}
                        onChange={(e) =>
                          setAuthReferralCode(e.target.value.toUpperCase())
                        }
                        placeholder="e.g. KF-A1B2C3"
                        className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 font-mono text-sm uppercase outline-none focus:border-[#E11D48]"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      Delivery Address (Optional)
                    </label>
                    <input
                      type="text"
                      value={authAddress}
                      onChange={(e) => setAuthAddress(e.target.value)}
                      placeholder="Mohalla / Street / Near landmark"
                      className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#E11D48]"
                    />
                  </div>

                  {authError && (
                    <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authSubmitting || authPassword.length < 6}
                    className="w-full rounded-xl bg-[#E11D48] py-3 text-sm font-bold text-white transition hover:bg-[#BE123C] disabled:opacity-50"
                  >
                    {authSubmitting ? "Saving..." : "Finish & Continue"}
                  </button>
                </form>
              </div>
            )}

            {/* ONE-TIME PASSWORD SETUP FOR EXISTING WHATSAPP / GOOGLE USERS */}
            {authStep === "set_password" && (
              <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#16A34A]">
                    1-Time Setup
                  </span>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(false)}
                    aria-label="Close modal"
                    className="rounded-full border border-zinc-200 p-1.5 text-zinc-600 transition hover:bg-zinc-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-zinc-900">
                  Set your login password
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                  Create a password once so next time you can log in directly
                  with your WhatsApp number — no OTP needed!
                </p>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAuthError(null);
                    if (authPassword.length < 6) {
                      setAuthError("Password must be at least 6 characters.");
                      return;
                    }
                    setAuthSubmitting(true);
                    try {
                      const res = await fetch("/api/customer/set-password", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          password: authPassword,
                          referralCode: referralEnabled
                            ? authReferralCode.trim()
                            : "",
                        }),
                      });
                      const data = (await res.json()) as {
                        ok?: boolean;
                        error?: string;
                      };
                      if (!res.ok || !data.ok) {
                        setAuthError(data.error ?? "Could not save password.");
                        return;
                      }
                      setAuthModalOpen(false);
                    } catch {
                      setAuthError("Network error. Please try again.");
                    } finally {
                      setAuthSubmitting(false);
                    }
                  }}
                  className="mt-5 space-y-3"
                >
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      autoFocus
                      minLength={6}
                      maxLength={200}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#E11D48]"
                    />
                  </div>

                  {referralEnabled && (
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700">
                        Referral Code (Optional — Get Rs. 150 OFF)
                      </label>
                      <input
                        type="text"
                        maxLength={20}
                        value={authReferralCode}
                        onChange={(e) =>
                          setAuthReferralCode(e.target.value.toUpperCase())
                        }
                        placeholder="e.g. KF-A1B2C3"
                        className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 font-mono text-sm uppercase outline-none focus:border-[#E11D48]"
                      />
                    </div>
                  )}

                  {authError && (
                    <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authSubmitting || authPassword.length < 6}
                    className="w-full rounded-xl bg-[#E11D48] py-3 text-sm font-bold text-white transition hover:bg-[#BE123C] disabled:opacity-50"
                  >
                    {authSubmitting ? "Saving..." : "Save Password & Continue"}
                  </button>
                </form>
              </div>
            )}

            {/* STEP 3A / 3B: LOGIN PASSWORD OR COMPLETE SIGN UP */}
            {(authStep === "login" || authStep === "signup") && (
              <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      setAuthStep("email");
                    }}
                    aria-label="Go back"
                    className="rounded-full p-1.5 text-zinc-700 transition hover:bg-zinc-100"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(false)}
                    aria-label="Close modal"
                    className="rounded-full border border-zinc-200 p-1.5 text-zinc-600 transition hover:bg-zinc-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-zinc-900">
                  {authStep === "login"
                    ? "Enter your password"
                    : "Complete your profile"}
                </h2>
                <p className="mt-1 text-xs font-medium text-zinc-500">
                  {authEmail}
                </p>

                <form
                  onSubmit={handleCustomerAuthSubmit}
                  className="mt-5 space-y-3"
                >
                  {authStep === "signup" && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700">
                          Full Name
                        </label>
                        <div className="relative mt-1">
                          <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                          <input
                            type="text"
                            required
                            value={authName}
                            onChange={(e) => setAuthName(e.target.value)}
                            placeholder="e.g. Ali Raza"
                            className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[#E11D48]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-zinc-700">
                          Mobile Number
                        </label>
                        <div className="relative mt-1">
                          <Phone className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                          <input
                            type="tel"
                            required
                            value={authPhone}
                            onChange={(e) => setAuthPhone(e.target.value)}
                            placeholder="0300-1234567"
                            className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[#E11D48]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-zinc-700">
                          Default Delivery Address
                        </label>
                        <div className="relative mt-1">
                          <MapPin className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                          <input
                            type="text"
                            value={authAddress}
                            onChange={(e) => setAuthAddress(e.target.value)}
                            placeholder="Mohalla / Street / Near landmark"
                            className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[#E11D48]"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      Password
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        autoFocus
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[#E11D48]"
                      />
                    </div>
                  </div>

                  {authStep === "signup" && referralEnabled && (
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700">
                        Referral Code (Optional — Get Rs. 150 OFF)
                      </label>
                      <div className="relative mt-1">
                        <Gift className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#E11D48]" />
                        <input
                          type="text"
                          maxLength={20}
                          value={authReferralCode}
                          onChange={(e) =>
                            setAuthReferralCode(e.target.value.toUpperCase())
                          }
                          placeholder="e.g. KF-A1B2C3"
                          className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 font-mono text-sm uppercase outline-none focus:border-[#E11D48]"
                        />
                      </div>
                    </div>
                  )}

                  {authError && (
                    <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="w-full rounded-xl bg-[#E11D48] py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#BE123C] disabled:opacity-50"
                  >
                    {authSubmitting
                      ? "Please wait..."
                      : authStep === "login"
                      ? "Log in to Khaofox"
                      : "Create Account"}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Past Orders History Modal */}
      {ordersModalOpen && customerUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setOrdersModalOpen(false)}
        >
          <div
            className="relative max-h-[85vh] w-full max-w-lg overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-zinc-900">
                  My Past Orders
                </h2>
                <p className="text-xs text-zinc-500">
                  {customerUser.name} • {customerUser.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOrdersModalOpen(false)}
                aria-label="Close orders"
                className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[65vh] space-y-3 overflow-y-auto p-6">
              {pastOrders.length === 0 ? (
                <p className="rounded-xl bg-zinc-50 p-6 text-center text-xs text-zinc-500">
                  You haven&apos;t placed any orders yet.
                </p>
              ) : (
                pastOrders.map((order) => {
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
                            href={`/track?code=${encodeURIComponent(order.orderCode)}&phone=${encodeURIComponent(customerUser.phone)}`}
                            onClick={() => setOrdersModalOpen(false)}
                            className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-bold text-zinc-700 hover:bg-zinc-50"
                          >
                            Track
                          </Link>
                          <Link
                            href={reorderHref}
                            onClick={() => setOrdersModalOpen(false)}
                            className="rounded-lg bg-[#E11D48] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#BE123C]"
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
          </div>
        </div>
      )}

      {/* Slide-Over Restaurant Filter Drawer */}
      <div
        aria-hidden={!filterDrawerOpen}
        className={`fixed inset-0 z-50 flex justify-end transition-opacity duration-200 ${
          filterDrawerOpen
            ? "pointer-events-auto bg-black/45 opacity-100 backdrop-blur-[2px]"
            : "pointer-events-none bg-black/0 opacity-0"
        }`}
        onClick={() => setFilterDrawerOpen(false)}
      >
        <div
          className={`flex h-full w-[86vw] max-w-sm flex-col bg-white shadow-2xl transition-transform duration-300 ease-out ${
            filterDrawerOpen ? "translate-x-0" : "translate-x-full"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-[#E11D48]">
                <SlidersHorizontal className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-zinc-900">
                  Filter &amp; Sort Kitchens
                </h2>
                <p className="text-[11px] text-zinc-500">
                  Find exactly what you&apos;re craving
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFilterDrawerOpen(false)}
              aria-label="Close filters"
              className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-5">
            {(
              [
                {
                  id: "all",
                  label: "All Kitchens",
                  desc: "Show every restaurant in your area",
                },
                {
                  id: "open",
                  label: "Open Now",
                  desc: "Currently accepting live orders",
                },
                {
                  id: "free_delivery",
                  label: "Free Delivery",
                  desc: "Free delivery or free above target order",
                },
                {
                  id: "fastest",
                  label: "Fastest Delivery",
                  desc: "Sorted by quickest delivery time",
                },
                {
                  id: "top_rated",
                  label: "Top Rated (4.5+)",
                  desc: "Highest customer ratings first",
                },
                {
                  id: "under_500",
                  label: "Under Rs. 500",
                  desc: "Budget-friendly meals & snacks",
                },
                {
                  id: "deals",
                  label: "Deals Only",
                  desc: "Kitchens offering active combo deals",
                },
              ] as const
            ).map((opt) => {
              const active = smartFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSmartFilter(opt.id);
                    setFilterDrawerOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                    active
                      ? "border-[#E11D48] bg-rose-50/70"
                      : "border-zinc-200 bg-white hover:bg-zinc-50"
                  }`}
                >
                  <div>
                    <p className="text-sm font-bold text-zinc-900">
                      {opt.label}
                    </p>
                    <p className="text-[11px] text-zinc-500">{opt.desc}</p>
                  </div>
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? "border-[#E11D48] bg-[#E11D48] text-white"
                        : "border-zinc-300 bg-white"
                    }`}
                  >
                    {active && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 border-t border-zinc-100 px-5 py-4">
            <button
              type="button"
              onClick={() => {
                setSmartFilter("all");
                setSelectedCategory("All");
                setFilterDrawerOpen(false);
              }}
              className="rounded-xl border border-zinc-200 px-4 py-2.5 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setFilterDrawerOpen(false)}
              className="flex-1 rounded-xl bg-[#E11D48] py-2.5 text-xs font-bold text-white hover:bg-[#BE123C]"
            >
              Show {filteredRestaurants.length}{" "}
              {filteredRestaurants.length === 1 ? "Kitchen" : "Kitchens"}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Delivery Location Bottom Sheet */}
      {mobileLocationSheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:hidden">
          <button
            type="button"
            aria-label="Close location picker"
            onClick={() => setMobileLocationSheetOpen(false)}
            className="absolute inset-0 cursor-default"
          />
          <div className="relative z-10 w-full max-w-lg rounded-t-3xl bg-white px-4 pt-3 pb-6 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-200" />

            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-zinc-900">
                  {t.selectAddress}
                </h2>
                <p className="text-[11px] font-medium text-zinc-500">
                  {livePlaceLabel && isLiveLocation
                    ? `Near ${livePlaceLabel}`
                    : t.useLiveGpsSub}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileLocationSheetOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 transition hover:bg-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Real-Time GPS Auto-Detect Action Card */}
            <button
              type="button"
              onClick={() => handleAutoDetectLocation(true)}
              disabled={detectingLocation}
              className="mt-4 flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-4 py-3 text-left text-white shadow-md transition active:scale-[0.99] disabled:opacity-70"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <LocateFixed
                  className={`h-5 w-5 ${detectingLocation ? "animate-spin" : ""}`}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold">
                  {detectingLocation ? t.detectingLoc : t.useLiveGps}
                </span>
                <span className="mt-0.5 block text-[11px] text-rose-100">
                  {isLiveLocation && locationDetectNote
                    ? locationDetectNote
                    : t.useLiveGpsSub}
                </span>
              </span>
            </button>

            {locationDetectNote && !isLiveLocation && (
              <p className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                {locationDetectNote}
              </p>
            )}

            {/* Area Cards List */}
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  selectArea("all", { manual: true });
                  setMobileLocationSheetOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-3 text-left transition ${
                  selectedArea === "all"
                    ? "border-[#E11D48] bg-rose-50/70"
                    : "border-zinc-200 bg-white hover:bg-zinc-50"
                }`}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                      selectedArea === "all"
                        ? "bg-[#E11D48] text-white"
                        : "bg-zinc-100 text-zinc-600"
                    }`}
                  >
                    <MapPin className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-zinc-900">
                      {t.allAreas}
                    </span>
                    <span className="block text-[11px] text-zinc-500">
                      {areaRestaurantCounts.all ?? 0} kitchens available
                    </span>
                  </span>
                </span>
                {selectedArea === "all" && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E11D48] text-white">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                )}
              </button>

              {areas.map((area) => {
                const active = selectedArea === area.slug;
                const isNearest = liveNearestSlug === area.slug;
                const count = areaRestaurantCounts[area.slug] ?? 0;
                return (
                  <button
                    key={area.slug}
                    type="button"
                    onClick={() => {
                      selectArea(area.slug, { manual: true });
                      setMobileLocationSheetOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-3 text-left transition ${
                      active
                        ? "border-[#E11D48] bg-rose-50/70"
                        : "border-zinc-200 bg-white hover:bg-zinc-50"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                          active
                            ? "bg-[#E11D48] text-white"
                            : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        <MapPin className="h-4 w-4" />
                      </span>
                      <span>
                        <span className="flex items-center gap-1.5 text-sm font-bold text-zinc-900">
                          <span>{area.name}</span>
                          {isNearest && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              {t.nearestTag}
                            </span>
                          )}
                        </span>
                        <span className="block text-[11px] text-zinc-500">
                          {count > 0
                            ? `${count} ${count === 1 ? "kitchen" : "kitchens"} delivering`
                            : "Restaurants coming soon"}
                        </span>
                      </span>
                    </span>
                    {active && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E11D48] text-white">
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {/* Native-App Floating Pill Bottom Nav + Search / Carts / Account Mobile Views */}
      <KhaofoxMobileAppShell
        activeTab={mobileAppTab}
        onTabChange={setMobileAppTab}
        selectedAreaLabel={selectedAreaLabel}
        fulfillmentMode={fulfillmentMode}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        categories={CATEGORIES}
        onSelectCategory={(catId) => setSelectedCategory(catId)}
        onOpenFavorites={() => {
          setSmartFilter("favorites");
          setTimeout(() => {
            document
              .getElementById("restaurants-list")
              ?.scrollIntoView({ behavior: "smooth" });
          }, 80);
        }}
        favoritesCount={favoriteIds.length}
        restaurants={restaurants}
        matchingDishes={matchingDishes}
        customerUser={customerUser}
        pastOrdersCount={pastOrders.length}
        referralEnabled={referralEnabled}
        onOpenAuth={(mode) => {
          setAuthMode(mode);
          setAuthStep("welcome");
          setAuthError(null);
          setAuthModalOpen(true);
        }}
        onLogout={() => void handleCustomerLogout()}
        onOpenLocationSheet={() => setMobileLocationSheetOpen(true)}
      />
    </div>
  );
}
