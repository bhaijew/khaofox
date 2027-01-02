"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  Bike,
  Bookmark,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  Flame,
  FolderPlus,
  History,
  ImagePlus,
  Layers,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageSquareReply,
  Package,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  UploadCloud,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { PartnerCategory } from "@/app/api/partner/categories/route";
import type { PartnerCoupon } from "@/app/api/partner/coupons/route";
import {
  compressImageFile,
  formatKbLabel,
  type ImageCompressionPreset,
} from "@/lib/image-compress";
import type { PartnerDeletionRequest } from "@/app/api/partner/delete-request/route";
import type { PartnerMenuItem } from "@/app/api/partner/menu/route";
import type {
  PartnerOrder,
  PartnerOrdersSummary,
} from "@/app/api/partner/orders/route";
import type { PromotionRequestItem } from "@/app/api/partner/promotions/route";
import type { SubscriptionRequestItem } from "@/app/api/partner/subscription/route";
import { LocationPickerMap } from "@/components/LocationPickerMap";
import { PartnerAccountPanel } from "@/components/PartnerAccountPanel";
import { PartnerReviewsPanel } from "@/components/PartnerReviewsPanel";
import { PartnerSalesAnalyticsCard } from "@/components/PartnerSalesAnalyticsCard";
import {
  PartnerTaxAgreementModal,
  type TaxDeclarationSummary,
} from "@/components/PartnerTaxDeclaration";
import { ProductVariantsEditor } from "@/components/ProductVariantsEditor";
import type { PartnerSession } from "@/lib/auth";
import { PRESET_CANCEL_REASONS } from "@/lib/delivery-pricing";
import type { PartnerBootstrapData } from "@/lib/partner-bootstrap";
import type {
  ProductAddonOption,
  ProductAddonsConfig,
  ProductVariantOption,
} from "@/lib/restaurants";
import {
  computeEffectiveIsOpen,
  DEFAULT_CLOSING_TIME,
  DEFAULT_OPENING_TIME,
  formatCurrentKarachiTime,
  formatStoreHours,
  formatTime12h,
  type ShiftWindow,
} from "@/lib/store-hours";

export type PartnerTab =
  | "orders"
  | "history"
  | "reviews"
  | "branding"
  | "categories"
  | "products"
  | "deals"
  | "catalog"
  | "coupons"
  | "menu"
  | "account"
  | "subscription"
  | "promotions";

const EMPTY_ADDONS: ProductAddonsConfig = {
  toppings: [],
  veggies: [],
  baseSauces: [],
  frequentlyBought: [],
};

const ADDON_GROUPS: {
  key: keyof ProductAddonsConfig;
  label: string;
  placeholder: string;
}[] = [
  { key: "toppings", label: "Topping", placeholder: "e.g. Extra Cheese, Jalapenos" },
  { key: "veggies", label: "Veggies", placeholder: "e.g. Onion, Capsicum, Olives" },
  { key: "baseSauces", label: "Base Sauce", placeholder: "e.g. Garlic Mayo, Chipotle" },
  {
    key: "frequentlyBought",
    label: "Frequently Bought Together",
    placeholder: "e.g. Cold Drink 345ml, Fries",
  },
];

function AddonsBuilder({
  value,
  onChange,
}: {
  value: ProductAddonsConfig;
  onChange: (next: ProductAddonsConfig) => void;
}) {
  const [draftNames, setDraftNames] = useState<Record<keyof ProductAddonsConfig, string>>({
    toppings: "",
    veggies: "",
    baseSauces: "",
    frequentlyBought: "",
  });
  const [draftPrices, setDraftPrices] = useState<Record<keyof ProductAddonsConfig, string>>({
    toppings: "",
    veggies: "",
    baseSauces: "",
    frequentlyBought: "",
  });

  function addOption(groupKey: keyof ProductAddonsConfig) {
    const name = draftNames[groupKey].trim();
    if (!name) return;
    const rawPrice = Number(draftPrices[groupKey]);
    const pricePkr =
      Number.isFinite(rawPrice) && rawPrice >= 0 ? Math.round(rawPrice) : 0;

    const existing = value[groupKey];
    if (existing.some((o) => o.name.toLowerCase() === name.toLowerCase())) return;

    onChange({
      ...value,
      [groupKey]: [...existing, { name, pricePkr }],
    });
    setDraftNames((prev) => ({ ...prev, [groupKey]: "" }));
    setDraftPrices((prev) => ({ ...prev, [groupKey]: "" }));
  }

  function removeOption(groupKey: keyof ProductAddonsConfig, idx: number) {
    onChange({
      ...value,
      [groupKey]: value[groupKey].filter((_, i) => i !== idx),
    });
  }

  return (
    <div className="min-w-0 space-y-3 overflow-hidden rounded-[5px] border border-zinc-200 bg-zinc-50/70 p-3 sm:p-3.5">
      <p className="text-xs font-bold text-zinc-800">
        Product Options (Optional)
      </p>
      {ADDON_GROUPS.map((group) => {
        const items: ProductAddonOption[] = value[group.key];
        return (
          <div key={group.key} className="space-y-1.5 border-t border-zinc-200/70 pt-2.5 first:border-t-0 first:pt-0">
            <span className="block text-[11px] font-bold text-zinc-700">
              {group.label}
            </span>
            <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_auto] gap-1.5 sm:grid-cols-[minmax(0,1fr)_5rem_auto]">
              <input
                type="text"
                value={draftNames[group.key]}
                onChange={(e) =>
                  setDraftNames((prev) => ({ ...prev, [group.key]: e.target.value }))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addOption(group.key);
                  }
                }}
                placeholder={group.placeholder}
                className="min-w-0 w-full rounded-[5px] border border-zinc-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#E4002B]"
              />
              <input
                type="number"
                min={0}
                max={50000}
                value={draftPrices[group.key]}
                onChange={(e) =>
                  setDraftPrices((prev) => ({ ...prev, [group.key]: e.target.value }))
                }
                placeholder="+Rs."
                className="min-w-0 w-full rounded-[5px] border border-zinc-200 bg-white px-2 py-1.5 text-xs outline-none focus:border-[#E4002B]"
              />
              <button
                type="button"
                onClick={() => addOption(group.key)}
                className="shrink-0 rounded-[5px] bg-zinc-900 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-zinc-800"
              >
                + Add
              </button>
            </div>
            {items.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {items.map((opt, idx) => (
                  <span
                    key={`${group.key}-${opt.name}`}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-zinc-800"
                  >
                    <span>
                      {opt.name}
                      {opt.pricePkr > 0 ? ` (+Rs. ${opt.pricePkr})` : " (Free)"}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeOption(group.key, idx)}
                      aria-label={`Remove ${opt.name}`}
                      className="text-zinc-400 hover:text-rose-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface PartnerDashboardProps {
  session: PartnerSession;
  initialTab?: PartnerTab;
  initialData?: PartnerBootstrapData | null;
}

const STATUS_BADGES: Record<string, { label: string; style: string }> = {
  pending: { label: "Pending", style: "bg-amber-100 text-amber-800" },
  accepted: { label: "Accepted", style: "bg-blue-100 text-blue-800" },
  preparing: { label: "Preparing", style: "bg-purple-100 text-purple-800" },
  out_for_delivery: {
    label: "Out for Delivery",
    style: "bg-indigo-100 text-indigo-800",
  },
  delivered: { label: "Delivered", style: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "Cancelled", style: "bg-zinc-200 text-zinc-700" },
};

const FILTER_TABS = [
  { id: "all", label: "All Orders" },
  { id: "pending", label: "Pending" },
  { id: "preparing", label: "Preparing" },
  { id: "out_for_delivery", label: "Out for Delivery" },
  { id: "delivered", label: "Delivered" },
] as const;

const PRESET_CATEGORIES = [
  "Biryani",
  "Zinger",
  "Burger",
  "Pizza",
  "Karahi",
  "BBQ",
  "Chai",
  "Desserts",
  "Deals",
] as const;

async function readImageAsDataUrl(
  file: File,
  preset: ImageCompressionPreset = "menu"
): Promise<{ dataUrl: string; summary: string }> {
  const result = await compressImageFile(file, preset);
  const saved =
    result.compressedBytes < result.originalBytes
      ? `Auto-compressed: ${formatKbLabel(result.originalBytes)} → ${formatKbLabel(result.compressedBytes)}`
      : `Optimized: ${formatKbLabel(result.compressedBytes)}`;
  return { dataUrl: result.dataUrl, summary: saved };
}

function playNewOrderChime() {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };
    playTone(880, now, 0.18);
    playTone(1174.66, now + 0.16, 0.28);
  } catch {
    // Ignore autoplay restrictions before user interaction
  }
}

export function PartnerDashboard({
  session,
  initialTab = "orders",
  initialData = null,
}: PartnerDashboardProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<PartnerTab>(initialTab);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [partnerEmail, setPartnerEmail] = useState(session.email);

  const navigateTab = useCallback((tab: PartnerTab, path: string) => {
    setActiveTab(tab);
    setSidebarOpen(false);
    if (typeof window !== "undefined" && window.location.pathname !== path) {
      window.history.pushState({ tab }, "", path);
    }
  }, []);

  useEffect(() => {
    const pathToTab = (pathname: string): PartnerTab => {
      if (pathname.startsWith("/partner/history")) return "history";
      if (pathname.startsWith("/partner/reviews")) return "reviews";
      if (pathname.startsWith("/partner/categories")) return "categories";
      if (pathname.startsWith("/partner/products")) return "products";
      if (pathname.startsWith("/partner/deals")) return "deals";
      if (pathname.startsWith("/partner/catalog")) return "catalog";
      if (pathname.startsWith("/partner/coupons")) return "coupons";
      if (pathname.startsWith("/partner/account")) return "account";
      if (pathname.startsWith("/partner/subscription")) return "subscription";
      if (pathname.startsWith("/partner/promotions")) return "promotions";
      return "orders";
    };
    const handlePop = () => {
      setActiveTab(pathToTab(window.location.pathname));
    };
    window.addEventListener("popstate", handlePop);
    return () => window.removeEventListener("popstate", handlePop);
  }, []);

  const initProfile = initialData?.profile ?? null;

  // Subscription & Promotions state
  const [subTxId, setSubTxId] = useState("");
  const [subRequests, setSubRequests] = useState<SubscriptionRequestItem[]>(
    () => initialData?.subscriptions ?? []
  );
  const [subSubmitting, setSubSubmitting] = useState(false);
  const [subError, setSubError] = useState<string | null>(null);
  const [promoPackage, setPromoPackage] = useState<"6days" | "3days">("6days");
  const [promoTxId, setPromoTxId] = useState("");
  const [promoRequests, setPromoRequests] = useState<PromotionRequestItem[]>(
    () => initialData?.promotions ?? []
  );
  const [promoSubmitting, setPromoSubmitting] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);

  // Orders state + 15s Auto-Refresh & Sound (Current Shift Only)
  const [orders, setOrders] = useState<PartnerOrder[]>(
    () => initialData?.orders ?? []
  );
  const [shiftInfo, setShiftInfo] = useState<ShiftWindow | null>(
    () => initialData?.shiftInfo ?? null
  );
  const [totalHistoryCount, setTotalHistoryCount] = useState(
    () => initialData?.totalHistoryCount ?? 0
  );
  const [loadingOrders, setLoadingOrders] = useState(!initialData);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [togglingSaveOrderId, setTogglingSaveOrderId] = useState<string | null>(
    null
  );
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [newOrderToast, setNewOrderToast] = useState(false);
  const knownOrderIdsRef = useRef<Set<string>>(
    new Set((initialData?.orders ?? []).map((o) => o.id))
  );
  const initialOrdersLoadedRef = useRef(Boolean(initialData));

  // Order History & Search state (All Saved Orders in PostgreSQL)
  const [historyOrders, setHistoryOrders] = useState<PartnerOrder[]>([]);
  const [historySummary, setHistorySummary] = useState<PartnerOrdersSummary>({
    totalOrders: 0,
    totalRevenuePkr: 0,
    deliveredCount: 0,
    cancelledCount: 0,
    savedCount: 0,
  });
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyStatus, setHistoryStatus] = useState("all");
  const [historyFrom, setHistoryFrom] = useState("");
  const [historyTo, setHistoryTo] = useState("");
  const [historySavedOnly, setHistorySavedOnly] = useState(false);

  // Branding & Store Settings state
  const [phone, setPhone] = useState(() => initProfile?.phone ?? "");
  const [deliveryTimeMins, setDeliveryTimeMins] = useState(
    () => initProfile?.deliveryTimeMins ?? 30
  );
  const [deliveryFeePkr, setDeliveryFeePkr] = useState(
    () => initProfile?.deliveryFeePkr ?? 0
  );
  const [minOrderPkr, setMinOrderPkr] = useState(
    () => initProfile?.minOrderPkr ?? 0
  );
  const [freeDeliveryMinPkr, setFreeDeliveryMinPkr] = useState(
    () => initProfile?.freeDeliveryMinPkr ?? 0
  );
  const [distancePricingEnabled, setDistancePricingEnabled] = useState(
    () => Boolean(initProfile?.distancePricingEnabled)
  );
  const [baseDeliveryKm, setBaseDeliveryKm] = useState(
    () => initProfile?.baseDeliveryKm ?? 3
  );
  const [perKmFeePkr, setPerKmFeePkr] = useState(
    () => initProfile?.perKmFeePkr ?? 0
  );
  const [maxDeliveryKm, setMaxDeliveryKm] = useState(
    () => initProfile?.maxDeliveryKm ?? 0
  );
  const [deliveryEnabled, setDeliveryEnabled] = useState(
    () => initProfile?.deliveryEnabled ?? true
  );
  const [pickupEnabled, setPickupEnabled] = useState(
    () => initProfile?.pickupEnabled ?? true
  );
  const [packagingFeePkr, setPackagingFeePkr] = useState(
    () => initProfile?.packagingFeePkr ?? 0
  );
  const [busyMode, setBusyMode] = useState(() => Boolean(initProfile?.busyMode));
  const [busyExtraMins, setBusyExtraMins] = useState(
    () => initProfile?.busyExtraMins ?? 15
  );
  const [togglingBusy, setTogglingBusy] = useState(false);
  const [cancelModalOrder, setCancelModalOrder] = useState<PartnerOrder | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [isOpen, setIsOpen] = useState(() => initProfile?.isOpen ?? true);
  const [openingTime, setOpeningTime] = useState(
    () => initProfile?.openingTime || DEFAULT_OPENING_TIME
  );
  const [closingTime, setClosingTime] = useState(
    () => initProfile?.closingTime || DEFAULT_CLOSING_TIME
  );
  const [lastOrderTime, setLastOrderTime] = useState(
    () => initProfile?.lastOrderTime ?? ""
  );
  const [enforceSchedule, setEnforceSchedule] = useState(
    () => Boolean(initProfile?.enforceSchedule)
  );
  const [liveEffectiveIsOpen, setLiveEffectiveIsOpen] = useState(
    () => initProfile?.effectiveIsOpen ?? true
  );
  const [currentPktLabel, setCurrentPktLabel] = useState("");
  const [savingTimings, setSavingTimings] = useState(false);
  const [timingsNotice, setTimingsNotice] = useState<string | null>(null);
  const [togglingOpen, setTogglingOpen] = useState(false);
  const [offerText, setOfferText] = useState(() => initProfile?.offerText ?? "");
  const [logoUrl, setLogoUrl] = useState<string | null>(
    () => initProfile?.logoUrl ?? null
  );
  const [bannerUrl, setBannerUrl] = useState<string | null>(
    () => initProfile?.bannerUrl ?? null
  );
  const [fullAddress, setFullAddress] = useState(
    () => initProfile?.fullAddress ?? ""
  );
  const [latitude, setLatitude] = useState<number | null>(
    () => initProfile?.latitude ?? null
  );
  const [longitude, setLongitude] = useState<number | null>(
    () => initProfile?.longitude ?? null
  );
  const [areaSlug, setAreaSlug] = useState(
    () => initProfile?.areaSlug || "sohawa"
  );
  const [onlinePaymentAllowed, setOnlinePaymentAllowed] = useState(
    () => Boolean(initProfile?.onlinePaymentAllowed)
  );
  const [onlinePaymentEnabled, setOnlinePaymentEnabled] = useState(
    () => Boolean(initProfile?.onlinePaymentEnabled)
  );
  const [easypaisaNumber, setEasypaisaNumber] = useState(
    () => initProfile?.easypaisaNumber ?? ""
  );
  const [easypaisaTitle, setEasypaisaTitle] = useState(
    () => initProfile?.easypaisaTitle ?? ""
  );
  const [jazzcashNumber, setJazzcashNumber] = useState(
    () => initProfile?.jazzcashNumber ?? ""
  );
  const [jazzcashTitle, setJazzcashTitle] = useState(
    () => initProfile?.jazzcashTitle ?? ""
  );
  const [proofModalOrder, setProofModalOrder] = useState<PartnerOrder | null>(
    null
  );
  const [taxDeclaration, setTaxDeclaration] = useState<TaxDeclarationSummary>(
    () => ({
      accepted: Boolean(initProfile?.taxAgreementAccepted),
      acceptedAt: initProfile?.taxAgreementAcceptedAt ?? null,
      ownerName: initProfile?.taxAgreementOwnerName ?? null,
      cnicOrNtn: initProfile?.taxAgreementCnic ?? null,
      acceptedIp: initProfile?.taxAgreementIp ?? null,
      version: initProfile?.taxAgreementVersion ?? "v1.0",
      restaurantName: initProfile?.name ?? session.restaurantName,
      areaName: initProfile?.areaName ?? "",
      phone: initProfile?.phone ?? "",
      email: session.email,
      referenceId: `KF-TAX-${session.restaurantId.slice(0, 8).toUpperCase()}`,
    })
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [testingWaAlert, setTestingWaAlert] = useState(false);
  const [waAlertNotice, setWaAlertNotice] = useState<string | null>(null);
  const [waAlertError, setWaAlertError] = useState<string | null>(null);

  // Restaurant Delete Request (Admin approval required)
  const [deletionRequest, setDeletionRequest] =
    useState<PartnerDeletionRequest | null>(
      () => initialData?.deletionRequest ?? null
    );
  const [showDeleteForm, setShowDeleteForm] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [submittingDelete, setSubmittingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteNotice, setDeleteNotice] = useState<string | null>(null);

  // Coupons state
  const [coupons, setCoupons] = useState<PartnerCoupon[]>(
    () => initialData?.coupons ?? []
  );
  const [couponCode, setCouponCode] = useState("");
  const [couponType, setCouponType] = useState<"flat" | "percent">("flat");
  const [couponValue, setCouponValue] = useState("");
  const [couponMinOrder, setCouponMinOrder] = useState("");
  const [addingCoupon, setAddingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  // Menu & Categories state (Add + Edit + Dish Photo + Add-ons)
  const [menuItems, setMenuItems] = useState<PartnerMenuItem[]>(
    () => initialData?.menu ?? []
  );
  const [customCategories, setCustomCategories] = useState<PartnerCategory[]>(
    () => initialData?.categories ?? []
  );
  const [newCategoryName, setNewCategoryName] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const [dishName, setDishName] = useState("");
  const [dishCategory, setDishCategory] = useState("Biryani");
  const [customCategory, setCustomCategory] = useState("");
  const [dishPrice, setDishPrice] = useState("");
  const [dishDescription, setDishDescription] = useState("");
  const [dishImageUrl, setDishImageUrl] = useState<string | null>(null);
  const [dishVariants, setDishVariants] = useState<ProductVariantOption[]>([]);
  const [dishAddons, setDishAddons] = useState<ProductAddonsConfig>(EMPTY_ADDONS);
  const [quickStockOpen, setQuickStockOpen] = useState(false);
  const [quickStockSearch, setQuickStockSearch] = useState("");
  const [addingDish, setAddingDish] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [productNotice, setProductNotice] = useState<string | null>(null);
  const [productSubView, setProductSubView] = useState<"add" | "list">("add");
  const [productSearch, setProductSearch] = useState("");
  const [productCategoryFilter, setProductCategoryFilter] = useState("all");
  const [catalogTypeFilter, setCatalogTypeFilter] = useState<
    "all" | "products" | "deals"
  >("all");
  const [catalogStatusFilter, setCatalogStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");

  // Deals state
  const [dealName, setDealName] = useState("");
  const [dealCategory, setDealCategory] = useState("Deals");
  const [dealPrice, setDealPrice] = useState("");
  const [dealOriginalPrice, setDealOriginalPrice] = useState("");
  const [dealDescription, setDealDescription] = useState("");
  const [dealImageUrl, setDealImageUrl] = useState<string | null>(null);
  const [dealVariants, setDealVariants] = useState<ProductVariantOption[]>([]);
  const [dealAddons, setDealAddons] = useState<ProductAddonsConfig>(EMPTY_ADDONS);
  const [addingDeal, setAddingDeal] = useState(false);
  const [dealError, setDealError] = useState<string | null>(null);
  const [dealNotice, setDealNotice] = useState<string | null>(null);
  const [dealSubView, setDealSubView] = useState<"add" | "list" | "offers">("add");

  // Self-Service Store Offers & Timed Dine-In Deal state
  const [autoDiscountPercent, setAutoDiscountPercent] = useState<number>(
    () => initProfile?.autoDiscountPercent ?? 0
  );
  const [autoDiscountMinPkr, setAutoDiscountMinPkr] = useState<number>(
    () => initProfile?.autoDiscountMinPkr ?? 1000
  );
  const [dineInDealEnabled, setDineInDealEnabled] = useState<boolean>(
    () => Boolean(initProfile?.dineInDealEnabled)
  );
  const [dineInDealTitle, setDineInDealTitle] = useState<string>(
    () => initProfile?.dineInDealTitle || "Dine-In Only: All Large Pizzas Rs. 1,000"
  );
  const [dineInDealDays, setDineInDealDays] = useState<1 | 3 | 7>(3);
  const [dineInDealExpiresAt, setDineInDealExpiresAt] = useState<string | null>(
    () => initProfile?.dineInDealExpiresAt ?? null
  );
  const [savingOffers, setSavingOffers] = useState(false);
  const [offersNotice, setOffersNotice] = useState<string | null>(null);
  const [offersError, setOffersError] = useState<string | null>(null);

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editImageUrl, setEditImageUrl] = useState<string | null>(null);
  const [editIsDeal, setEditIsDeal] = useState(false);
  const [editVariants, setEditVariants] = useState<ProductVariantOption[]>([]);
  const [editAddons, setEditAddons] = useState<ProductAddonsConfig>(EMPTY_ADDONS);
  const [savingEdit, setSavingEdit] = useState(false);

  // Single fast bootstrap call (only used as fallback if SSR initialData wasn't passed)
  const fetchInitialData = useCallback(async () => {
    const res = await fetch("/api/partner/bootstrap", { cache: "no-store" });
    if (res.status === 401) {
      router.push("/partner/login");
      return null;
    }
    if (!res.ok) {
      throw new Error("Bootstrap failed");
    }
    return (await res.json()) as PartnerBootstrapData;
  }, [router]);

  useEffect(() => {
    if (initialData) {
      return;
    }
    let active = true;
    fetchInitialData()
      .then((data) => {
        if (!active || !data) return;
        setOrders(data.orders);
        setShiftInfo(data.shiftInfo);
        setTotalHistoryCount(data.totalHistoryCount);
        knownOrderIdsRef.current = new Set(data.orders.map((o) => o.id));
        initialOrdersLoadedRef.current = true;
        setMenuItems(data.menu);
        setCustomCategories(data.categories);
        setCoupons(data.coupons);
        setSubRequests(data.subscriptions);
        setPromoRequests(data.promotions);
        setDeletionRequest(data.deletionRequest);
        if (data.profile) {
          setPhone(data.profile.phone);
          setDeliveryTimeMins(data.profile.deliveryTimeMins);
          setDeliveryFeePkr(data.profile.deliveryFeePkr);
          setMinOrderPkr(data.profile.minOrderPkr);
          setFreeDeliveryMinPkr(data.profile.freeDeliveryMinPkr ?? 0);
          setDistancePricingEnabled(Boolean(data.profile.distancePricingEnabled));
          setBaseDeliveryKm(data.profile.baseDeliveryKm ?? 3);
          setPerKmFeePkr(data.profile.perKmFeePkr ?? 0);
          setMaxDeliveryKm(data.profile.maxDeliveryKm ?? 0);
          setDeliveryEnabled(data.profile.deliveryEnabled ?? true);
          setPickupEnabled(data.profile.pickupEnabled ?? true);
          setPackagingFeePkr(data.profile.packagingFeePkr ?? 0);
          setBusyMode(Boolean(data.profile.busyMode));
          setBusyExtraMins(data.profile.busyExtraMins ?? 15);
          setIsOpen(data.profile.isOpen);
          setOpeningTime(data.profile.openingTime || DEFAULT_OPENING_TIME);
          setClosingTime(data.profile.closingTime || DEFAULT_CLOSING_TIME);
          setLastOrderTime(data.profile.lastOrderTime ?? "");
          setEnforceSchedule(Boolean(data.profile.enforceSchedule));
          setAutoDiscountPercent(Number(data.profile.autoDiscountPercent ?? 0));
          setAutoDiscountMinPkr(Number(data.profile.autoDiscountMinPkr ?? 1000));
          setDineInDealEnabled(Boolean(data.profile.dineInDealEnabled));
          if (data.profile.dineInDealTitle) {
            setDineInDealTitle(data.profile.dineInDealTitle);
          }
          setDineInDealExpiresAt(data.profile.dineInDealExpiresAt ?? null);
          setOfferText(data.profile.offerText ?? "");
          setLogoUrl(data.profile.logoUrl);
          setBannerUrl(data.profile.bannerUrl);
          setFullAddress(data.profile.fullAddress ?? "");
          setLatitude(data.profile.latitude ?? null);
          setLongitude(data.profile.longitude ?? null);
          if (data.profile.areaSlug) setAreaSlug(data.profile.areaSlug);
          setOnlinePaymentAllowed(Boolean(data.profile.onlinePaymentAllowed));
          setOnlinePaymentEnabled(Boolean(data.profile.onlinePaymentEnabled));
          setEasypaisaNumber(data.profile.easypaisaNumber ?? "");
          setEasypaisaTitle(data.profile.easypaisaTitle ?? "");
          setJazzcashNumber(data.profile.jazzcashNumber ?? "");
          setJazzcashTitle(data.profile.jazzcashTitle ?? "");
        }
      })
      .catch(() => {
        if (active) setOrdersError("Could not load dashboard data.");
      })
      .finally(() => {
        if (active) setLoadingOrders(false);
      });

    return () => {
      active = false;
    };
  }, [fetchInitialData, initialData]);

  // Keep live effective open/closed status synced with Pakistan wall clock every 2s
  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      setCurrentPktLabel(formatCurrentKarachiTime(now));
      setLiveEffectiveIsOpen(
        computeEffectiveIsOpen(
          {
            manualIsOpen: isOpen,
            openingTime,
            closingTime,
            lastOrderTime: lastOrderTime || null,
            enforceSchedule,
          },
          now
        )
      );
    };
    syncClock();
    const timer = window.setInterval(syncClock, 2_000);
    return () => window.clearInterval(timer);
  }, [isOpen, openingTime, closingTime, lastOrderTime, enforceSchedule]);

  // Real-Time Instant SSE New-Order Stream + 12-second Fallback Auto-Refresh (Current Shift)
  useEffect(() => {
    if (!autoRefresh) return;
    let active = true;

    const pullLatestOrders = async () => {
      try {
        const res = await fetch("/api/partner/orders?scope=shift", {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          orders?: PartnerOrder[];
          shiftInfo?: ShiftWindow;
          totalHistoryCount?: number;
        };
        if (!active) return;
        const latest = data.orders ?? [];

        if (data.shiftInfo) setShiftInfo(data.shiftInfo);
        if (typeof data.totalHistoryCount === "number") {
          setTotalHistoryCount(data.totalHistoryCount);
        }

        if (initialOrdersLoadedRef.current) {
          const hasNew = latest.some(
            (o) => !knownOrderIdsRef.current.has(o.id)
          );
          if (hasNew) {
            if (soundEnabled) {
              playNewOrderChime();
            }
            setNewOrderToast(true);
            window.setTimeout(() => setNewOrderToast(false), 5000);
          }
        }
        knownOrderIdsRef.current = new Set(latest.map((o) => o.id));
        initialOrdersLoadedRef.current = true;
        setOrders(latest);
      } catch {
        // Ignore transient poll errors
      }
    };

    // Real-time SSE listener: triggers immediate fetch the instant a customer places an order!
    let es: EventSource | null = null;
    if (typeof EventSource !== "undefined") {
      try {
        es = new EventSource("/api/partner/orders/stream");
        es.addEventListener("new_order", () => {
          void pullLatestOrders();
        });
      } catch {
        // Fallback polling continues seamlessly
      }
    }

    const timer = window.setInterval(() => {
      void pullLatestOrders();
    }, 12_000);

    return () => {
      active = false;
      window.clearInterval(timer);
      es?.close();
    };
  }, [autoRefresh, soundEnabled]);

  const loadOrderHistory = useCallback(
    async (overrides?: {
      q?: string;
      status?: string;
      from?: string;
      to?: string;
      savedOnly?: boolean;
    }) => {
      setHistoryLoading(true);
      setHistoryError(null);
      try {
        const params = new URLSearchParams({ scope: "history" });
        const qVal = (overrides?.q ?? historyQuery).trim();
        const statusVal = overrides?.status ?? historyStatus;
        const fromVal = overrides?.from ?? historyFrom;
        const toVal = overrides?.to ?? historyTo;
        const savedVal = overrides?.savedOnly ?? historySavedOnly;

        if (qVal) params.set("q", qVal);
        if (statusVal && statusVal !== "all") params.set("status", statusVal);
        if (fromVal) params.set("from", fromVal);
        if (toVal) params.set("to", toVal);
        if (savedVal) params.set("savedOnly", "true");

        const res = await fetch(`/api/partner/orders?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          router.push("/partner/login");
          return;
        }
        const data = (await res.json()) as {
          orders?: PartnerOrder[];
          summary?: PartnerOrdersSummary;
          error?: string;
        };
        if (!res.ok) {
          setHistoryError(data.error ?? "Could not load order history.");
          return;
        }
        setHistoryOrders(data.orders ?? []);
        if (data.summary) setHistorySummary(data.summary);
      } catch {
        setHistoryError("Network error while loading order history.");
      } finally {
        setHistoryLoading(false);
      }
    },
    [
      historyFrom,
      historyQuery,
      historySavedOnly,
      historyStatus,
      historyTo,
      router,
    ]
  );

  useEffect(() => {
    if (activeTab !== "history") return;
    const id = window.setTimeout(() => {
      void loadOrderHistory();
    }, 0);
    return () => window.clearTimeout(id);
  }, [activeTab, loadOrderHistory]);

  async function handleRefreshOrders() {
    setLoadingOrders(true);
    setOrdersError(null);
    try {
      const res = await fetch("/api/partner/orders?scope=shift", {
        cache: "no-store",
      });
      if (res.status === 401) {
        router.push("/partner/login");
        return;
      }
      const data = (await res.json()) as {
        orders?: PartnerOrder[];
        shiftInfo?: ShiftWindow;
        totalHistoryCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setOrdersError(data.error ?? "Could not load orders.");
        return;
      }
      setOrders(data.orders ?? []);
      if (data.shiftInfo) setShiftInfo(data.shiftInfo);
      if (typeof data.totalHistoryCount === "number") {
        setTotalHistoryCount(data.totalHistoryCount);
      }
    } catch {
      setOrdersError("Network error while refreshing orders.");
    } finally {
      setLoadingOrders(false);
    }
  }

  async function handleToggleSaveOrder(order: PartnerOrder) {
    const nextSaved = !order.isSaved;
    const prevOrders = orders;
    const prevHistory = historyOrders;
    const prevSummary = historySummary;

    // Instant optimistic UI update (0ms wait)
    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, isSaved: nextSaved } : o))
    );
    setHistoryOrders((prev) =>
      prev
        .map((o) => (o.id === order.id ? { ...o, isSaved: nextSaved } : o))
        .filter((o) => (!historySavedOnly ? true : o.isSaved))
    );
    setHistorySummary((prev) => ({
      ...prev,
      savedCount: Math.max(0, prev.savedCount + (nextSaved ? 1 : -1)),
    }));
    setTogglingSaveOrderId(order.id);
    try {
      const res = await fetch(`/api/partner/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isSaved: nextSaved }),
      });
      if (!res.ok) {
        setOrders(prevOrders);
        setHistoryOrders(prevHistory);
        setHistorySummary(prevSummary);
      }
    } catch {
      setOrders(prevOrders);
      setHistoryOrders(prevHistory);
      setHistorySummary(prevSummary);
    } finally {
      setTogglingSaveOrderId(null);
    }
  }

  function handleExportHistoryCsv() {
    if (historyOrders.length === 0) return;
    const esc = (v: unknown) => {
      const s = String(v ?? "").replace(/"/g, '""');
      return `"${s}"`;
    };
    const header = [
      "Order Code",
      "Date & Time",
      "Status",
      "Saved",
      "Customer Name",
      "Phone",
      "Address",
      "Items",
      "Total (PKR)",
      "Notes",
    ];
    const rows = historyOrders.map((o) => [
      o.orderCode,
      new Date(o.createdAt).toLocaleString("en-PK", {
        timeZone: "Asia/Karachi",
      }),
      o.status,
      o.isSaved ? "Yes" : "No",
      o.customerName,
      o.customerPhone,
      o.deliveryAddress,
      o.items.map((i) => `${i.quantity}x ${i.itemName}`).join("; "),
      o.totalPkr,
      o.notes ?? "",
    ]);
    const csv = [header, ...rows].map((r) => r.map(esc).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${session.restaurantSlug}-orders-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSaveTimingsQuick() {
    setSavingTimings(true);
    setTimingsNotice(null);
    setProfileError(null);
    const nextIsOpen = enforceSchedule ? true : isOpen;
    try {
      const res = await fetch("/api/partner/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openingTime,
          closingTime,
          lastOrderTime: lastOrderTime.trim() || null,
          enforceSchedule,
          isOpen: nextIsOpen,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        status?: { isOpen?: boolean };
      };
      if (!res.ok || !data.ok) {
        setProfileError(data.error ?? "Could not save store timings.");
        return;
      }
      setIsOpen(nextIsOpen);
      const effectiveNow =
        typeof data.status?.isOpen === "boolean"
          ? data.status.isOpen
          : computeEffectiveIsOpen({
              manualIsOpen: nextIsOpen,
              openingTime,
              closingTime,
              lastOrderTime: lastOrderTime.trim() || null,
              enforceSchedule,
            });
      setLiveEffectiveIsOpen(effectiveNow);
      setTimingsNotice(
        `Saved (${formatStoreHours(openingTime, closingTime)}) — Store is now ${
          effectiveNow ? "OPEN" : "Auto-CLOSED"
        } live for customers!`
      );
      void handleRefreshOrders();
    } catch {
      setProfileError("Network error while saving timings.");
    } finally {
      setSavingTimings(false);
    }
  }

  async function handleToggleBusyMode(
    nextBusy?: boolean,
    nextExtra?: number
  ) {
    const prevBusy = busyMode;
    const prevExtra = busyExtraMins;
    const targetBusy = typeof nextBusy === "boolean" ? nextBusy : !busyMode;
    const targetExtra = typeof nextExtra === "number" ? nextExtra : busyExtraMins;
    // Instant optimistic UI update
    setBusyMode(targetBusy);
    setBusyExtraMins(targetExtra);
    setTogglingBusy(true);
    try {
      const res = await fetch("/api/partner/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          busyMode: targetBusy,
          busyExtraMins: targetExtra,
        }),
      });
      if (!res.ok) {
        setBusyMode(prevBusy);
        setBusyExtraMins(prevExtra);
      }
    } catch {
      setBusyMode(prevBusy);
      setBusyExtraMins(prevExtra);
    } finally {
      setTogglingBusy(false);
    }
  }

  async function handleStatusChange(
    orderId: string,
    nextStatus: string,
    reason?: string
  ) {
    const prevOrders = orders;
    // Instant optimistic UI update so partner doesn't wait on network
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: nextStatus,
              cancelReason:
                nextStatus === "cancelled" ? reason ?? null : null,
            }
          : o
      )
    );
    setUpdatingOrderId(orderId);
    try {
      const response = await fetch(`/api/partner/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          ...(nextStatus === "cancelled" && reason ? { cancelReason: reason } : {}),
        }),
      });
      if (!response.ok) {
        setOrders(prevOrders);
      }
    } catch {
      setOrders(prevOrders);
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function handleConfirmCancelOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelModalOrder) return;
    setSubmittingCancel(true);
    try {
      await handleStatusChange(
        cancelModalOrder.id,
        "cancelled",
        cancelReason.trim() || "Cancelled by restaurant"
      );
      setCancelModalOrder(null);
      setCancelReason("");
    } finally {
      setSubmittingCancel(false);
    }
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileError(null);
    setProfileNotice(null);
    try {
      const { dataUrl, summary } = await readImageAsDataUrl(file, "logo");
      setLogoUrl(dataUrl);
      setProfileNotice(`Logo ready (${summary}) — click Save Settings to publish.`);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Invalid image.");
    }
  }

  async function handleBannerUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileError(null);
    setProfileNotice(null);
    try {
      const { dataUrl, summary } = await readImageAsDataUrl(file, "banner");
      setBannerUrl(dataUrl);
      setProfileNotice(`Cover Banner ready (${summary}) — click Save Settings to publish.`);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Invalid image.");
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice(null);
    setProfileError(null);
    try {
      const response = await fetch("/api/partner/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          deliveryTimeMins,
          deliveryFeePkr,
          minOrderPkr,
          freeDeliveryMinPkr,
          distancePricingEnabled,
          baseDeliveryKm,
          perKmFeePkr,
          maxDeliveryKm,
          deliveryEnabled,
          pickupEnabled,
          packagingFeePkr,
          busyMode,
          busyExtraMins,
          isOpen,
          openingTime,
          closingTime,
          enforceSchedule,
          offerText,
          logoUrl,
          bannerUrl,
          fullAddress,
          latitude,
          longitude,
          onlinePaymentEnabled: onlinePaymentAllowed
            ? onlinePaymentEnabled
            : false,
          easypaisaNumber,
          easypaisaTitle,
          jazzcashNumber,
          jazzcashTitle,
        }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setProfileError(data.error ?? "Could not save changes.");
        return;
      }
      setProfileNotice("Store settings, timings & branding saved!");
    } catch {
      setProfileError("Network error while saving.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSubmitDeleteRequest(e: React.FormEvent) {
    e.preventDefault();
    setDeleteError(null);
    setDeleteNotice(null);
    if (!deleteConfirmed) {
      setDeleteError("Please confirm the checkbox before submitting.");
      return;
    }
    setSubmittingDelete(true);
    try {
      const res = await fetch("/api/partner/delete-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: deleteReason }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        request?: PartnerDeletionRequest;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.request) {
        setDeleteError(data.error ?? "Could not submit deletion request.");
        return;
      }
      setDeletionRequest(data.request);
      setShowDeleteForm(false);
      setDeleteReason("");
      setDeleteConfirmed(false);
      setDeleteNotice(
        "Delete request sent! Super Admin will review and approve it."
      );
    } catch {
      setDeleteError("Network error while submitting request.");
    } finally {
      setSubmittingDelete(false);
    }
  }

  async function handleCancelDeleteRequest() {
    setSubmittingDelete(true);
    setDeleteError(null);
    setDeleteNotice(null);
    try {
      const res = await fetch("/api/partner/delete-request", {
        method: "DELETE",
      });
      if (res.ok) {
        setDeletionRequest(null);
        setDeleteNotice("Deletion request cancelled.");
      }
    } finally {
      setSubmittingDelete(false);
    }
  }

  async function handleToggleStoreOpen() {
    // If Auto-Schedule has closed the store outside hours, direct partner to timings card
    if (enforceSchedule && isOpen && !liveEffectiveIsOpen) {
      setActiveTab("branding");
      setTimingsNotice(
        `Store is Auto-CLOSED outside ${formatStoreHours(
          openingTime,
          closingTime
        )}. Update timings or uncheck Auto-Schedule to open manually.`
      );
      return;
    }

    const prevOpen = isOpen;
    const nextOpen = !isOpen;
    // Instant optimistic UI flip
    setIsOpen(nextOpen);
    setLiveEffectiveIsOpen(
      computeEffectiveIsOpen({
        manualIsOpen: nextOpen,
        openingTime,
        closingTime,
        enforceSchedule,
      })
    );
    setTogglingOpen(true);
    try {
      const res = await fetch("/api/partner/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isOpen: nextOpen }),
      });
      if (!res.ok) {
        setIsOpen(prevOpen);
      }
    } catch {
      setIsOpen(prevOpen);
    } finally {
      setTogglingOpen(false);
    }
  }

  async function handleAddCoupon(e: React.FormEvent) {
    e.preventDefault();
    setCouponError(null);
    const val = Number(couponValue);
    const minOrd = Number(couponMinOrder || 0);
    if (!couponCode.trim() || !Number.isFinite(val) || val <= 0) {
      setCouponError("Please enter a valid coupon code and discount value.");
      return;
    }
    setAddingCoupon(true);
    try {
      const res = await fetch("/api/partner/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: couponCode,
          discountType: couponType,
          discountValue: val,
          minOrderPkr: Number.isFinite(minOrd) ? minOrd : 0,
        }),
      });
      const data = (await res.json()) as {
        coupon?: PartnerCoupon;
        error?: string;
      };
      if (!res.ok || !data.coupon) {
        setCouponError(data.error ?? "Could not create coupon.");
        return;
      }
      setCoupons((prev) => [
        data.coupon!,
        ...prev.filter((c) => c.id !== data.coupon!.id),
      ]);
      setCouponCode("");
      setCouponValue("");
      setCouponMinOrder("");
    } catch {
      setCouponError("Network error while saving coupon.");
    } finally {
      setAddingCoupon(false);
    }
  }

  async function handleToggleCoupon(coupon: PartnerCoupon) {
    const nextActive = !coupon.isActive;
    const prevCoupons = coupons;
    setCoupons((prev) =>
      prev.map((c) => (c.id === coupon.id ? { ...c, isActive: nextActive } : c))
    );
    try {
      const res = await fetch("/api/partner/coupons", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: coupon.id, isActive: nextActive }),
      });
      if (!res.ok) setCoupons(prevCoupons);
    } catch {
      setCoupons(prevCoupons);
    }
  }

  async function handleDeleteCoupon(id: string) {
    const prevCoupons = coupons;
    setCoupons((prev) => prev.filter((c) => c.id !== id));
    try {
      const res = await fetch(`/api/partner/coupons?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) setCoupons(prevCoupons);
    } catch {
      setCoupons(prevCoupons);
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    setCategoryError(null);
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) {
      setCategoryError("Category name must be at least 2 characters.");
      return;
    }

    setAddingCategory(true);
    try {
      const response = await fetch("/api/partner/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = (await response.json()) as {
        category?: PartnerCategory;
        error?: string;
      };
      if (!response.ok || !data.category) {
        setCategoryError(data.error ?? "Could not add category.");
        return;
      }
      setCustomCategories((prev) => {
        const filtered = prev.filter((c) => c.id !== data.category!.id);
        return [...filtered, data.category!].sort((a, b) =>
          a.name.localeCompare(b.name)
        );
      });
      setNewCategoryName("");
    } catch {
      setCategoryError("Network error while adding category.");
    } finally {
      setAddingCategory(false);
    }
  }

  async function handleDeleteCategory(id: string) {
    const prevCats = customCategories;
    setCustomCategories((prev) => prev.filter((c) => c.id !== id));
    try {
      const response = await fetch(
        `/api/partner/categories?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (!response.ok) setCustomCategories(prevCats);
    } catch {
      setCustomCategories(prevCats);
    }
  }

  async function handleAddDeal(e: React.FormEvent) {
    e.preventDefault();
    setDealError(null);
    setDealNotice(null);
    const priceNum = Number(dealPrice);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setDealError("Please enter a valid PKR deal price.");
      return;
    }

    setAddingDeal(true);
    try {
      const response = await fetch("/api/partner/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: dealName,
          category: dealCategory.trim() || "Deals",
          pricePkr: priceNum,
          originalPricePkr: Number(dealOriginalPrice) > priceNum ? Number(dealOriginalPrice) : undefined,
          description: dealDescription,
          imageUrl: dealImageUrl,
          isDeal: true,
          variants: dealVariants,
          addonsConfig: dealAddons,
        }),
      });
      const data = (await response.json()) as {
        item?: PartnerMenuItem;
        error?: string;
      };
      if (!response.ok || !data.item) {
        setDealError(data.error ?? "Could not add deal.");
        return;
      }
      setMenuItems((prev) => [data.item as PartnerMenuItem, ...prev]);
      setDealName("");
      setDealPrice("");
      setDealOriginalPrice("");
      setDealDescription("");
      setDealImageUrl(null);
      setDealVariants([]);
      setDealAddons(EMPTY_ADDONS);
      setDealNotice("Deal published to your menu!");
    } catch {
      setDealError("Network error while adding deal.");
    } finally {
      setAddingDeal(false);
    }
  }

  async function handleSaveStoreOffers(e: React.FormEvent) {
    e.preventDefault();
    setSavingOffers(true);
    setOffersError(null);
    setOffersNotice(null);
    try {
      const res = await fetch("/api/partner/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          autoDiscountPercent,
          autoDiscountMinPkr,
          dineInDealEnabled,
          dineInDealTitle,
          dineInDealDays: dineInDealEnabled ? dineInDealDays : 0,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        offers?: {
          autoDiscountPercent?: number;
          autoDiscountMinPkr?: number;
          dineInDealEnabled?: boolean;
          dineInDealTitle?: string | null;
          dineInDealExpiresAt?: string | null;
        };
      };
      if (!res.ok || !data.ok) {
        setOffersError(data.error ?? "Could not save store offers.");
        return;
      }
      if (data.offers) {
        setAutoDiscountPercent(data.offers.autoDiscountPercent ?? 0);
        setAutoDiscountMinPkr(data.offers.autoDiscountMinPkr ?? 1000);
        setDineInDealEnabled(Boolean(data.offers.dineInDealEnabled));
        setDineInDealExpiresAt(data.offers.dineInDealExpiresAt ?? null);
      }
      setOffersNotice("Store offers & deals saved and live for customers!");
    } catch {
      setOffersError("Network error while saving offers.");
    } finally {
      setSavingOffers(false);
    }
  }

  async function handleAddDish(e: React.FormEvent) {
    e.preventDefault();
    setMenuError(null);
    setProductNotice(null);
    const finalCategory =
      dishCategory === "__custom__" ? customCategory.trim() : dishCategory;
    const priceNum = Number(dishPrice);

    if (!finalCategory || !Number.isFinite(priceNum) || priceNum < 0) {
      setMenuError("Please enter a valid category and PKR price.");
      return;
    }

    setAddingDish(true);
    try {
      const response = await fetch("/api/partner/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: dishName,
          category: finalCategory,
          pricePkr: priceNum,
          description: dishDescription,
          imageUrl: dishImageUrl,
          isDeal: false,
          variants: dishVariants,
          addonsConfig: dishAddons,
        }),
      });
      const data = (await response.json()) as {
        item?: PartnerMenuItem;
        error?: string;
      };
      if (!response.ok || !data.item) {
        setMenuError(data.error ?? "Could not add dish.");
        return;
      }
      setMenuItems((prev) => [...prev, data.item as PartnerMenuItem]);
      setDishName("");
      setDishPrice("");
      setDishDescription("");
      setDishImageUrl(null);
      setDishVariants([]);
      setDishAddons(EMPTY_ADDONS);
      setProductNotice("Product added to your menu!");
    } catch {
      setMenuError("Network error while adding dish.");
    } finally {
      setAddingDish(false);
    }
  }

  function startEditDish(item: PartnerMenuItem) {
    setEditingItemId(item.id);
    setEditName(item.name);
    setEditCategory(item.category);
    setEditPrice(String(item.pricePkr));
    setEditDescription(item.description ?? "");
    setEditImageUrl(item.imageUrl);
    setEditIsDeal(item.isDeal);
    setEditVariants(item.variants ?? []);
    setEditAddons(item.addonsConfig ?? EMPTY_ADDONS);
    setMenuError(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItemId) return;
    const priceNum = Number(editPrice);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setMenuError("Please enter a valid PKR price.");
      return;
    }

    setSavingEdit(true);
    setMenuError(null);
    try {
      const response = await fetch(`/api/partner/menu/${editingItemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          category: editCategory,
          pricePkr: priceNum,
          description: editDescription,
          imageUrl: editImageUrl,
          isDeal: editIsDeal,
          variants: editVariants,
          addonsConfig: editAddons,
        }),
      });
      const data = (await response.json()) as {
        item?: PartnerMenuItem;
        error?: string;
      };
      if (!response.ok || !data.item) {
        setMenuError(data.error ?? "Could not update dish.");
        return;
      }
      setMenuItems((prev) =>
        prev.map((m) =>
          m.id === editingItemId ? (data.item as PartnerMenuItem) : m
        )
      );
      setEditingItemId(null);
    } catch {
      setMenuError("Network error while updating dish.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleAvailability(item: PartnerMenuItem) {
    const nextAvailable = !item.isAvailable;
    const prevItems = menuItems;
    setMenuItems((prev) =>
      prev.map((m) =>
        m.id === item.id ? { ...m, isAvailable: nextAvailable } : m
      )
    );
    try {
      const response = await fetch(`/api/partner/menu/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAvailable: nextAvailable }),
      });
      if (!response.ok) setMenuItems(prevItems);
    } catch {
      setMenuItems(prevItems);
    }
  }

  async function handleDeleteDish(id: string) {
    const prevItems = menuItems;
    setMenuItems((prev) => prev.filter((m) => m.id !== id));
    try {
      const response = await fetch(`/api/partner/menu/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) setMenuItems(prevItems);
    } catch {
      setMenuItems(prevItems);
    }
  }

  async function handleLogout() {
    await fetch("/api/partner/logout", { method: "POST" });
    router.push("/partner/login");
    router.refresh();
  }

  const visibleOrders =
    statusFilter === "all"
      ? orders
      : orders.filter((o) => o.status === statusFilter);

  const pendingCount = orders.filter((o) => o.status === "pending").length;
  const activeCount = orders.filter((o) =>
    ["accepted", "preparing", "out_for_delivery"].includes(o.status)
  ).length;
  const deliveredCount = orders.filter((o) => o.status === "delivered").length;

  const availableCategories = Array.from(
    new Set([
      ...PRESET_CATEGORIES,
      ...customCategories.map((c) => c.name),
      ...menuItems.map((m) => m.category),
    ])
  ).sort((a, b) => a.localeCompare(b));

  const productItems = menuItems.filter((m) => !m.isDeal);
  const dealItems = menuItems.filter((m) => m.isDeal);

  return (
    <div className="min-h-screen overflow-x-clip bg-zinc-50 text-zinc-900 lg:flex">
      {/* Mobile Drawer Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (Scrollable Slider Drawer on Mobile, Fixed on Desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-dvh w-64 flex-col overflow-hidden border-r border-zinc-200 bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="shrink-0">
          <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
            <Link href="/" className="flex items-center">
              <Image
                src="/khaofox-logo.png"
                alt="Khaofox"
                width={150}
                height={47}
                className="h-9 w-auto object-contain"
              />
            </Link>

            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="rounded-[5px] p-1 text-zinc-500 hover:bg-zinc-100 lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="border-b border-zinc-100 px-5 py-3">
            <p className="truncate text-sm font-bold text-zinc-900">
              {session.restaurantName}
            </p>
            <p className="truncate text-xs text-zinc-500">{partnerEmail}</p>
          </div>
        </div>

        <nav
          className="no-scrollbar flex-1 space-y-1 overflow-y-auto p-3"
          aria-label="Partner Dashboard"
        >
            <button
              type="button"
              onClick={() => navigateTab("orders", "/partner")}
              className={`flex w-full items-center justify-between rounded-[5px] px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "orders"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ClipboardList className="h-4 w-4" />
                <span>Live Orders</span>
              </span>
              <span className="rounded-[5px] bg-white px-2 py-0.5 text-xs font-bold shadow-2xs">
                {orders.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigateTab("history", "/partner/history")}
              className={`flex w-full items-center justify-between rounded-[5px] px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "history"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <History className="h-4 w-4" />
                <span>Order History</span>
              </span>
              <span className="rounded-[5px] bg-white px-2 py-0.5 text-xs font-bold shadow-2xs">
                {totalHistoryCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigateTab("reviews", "/partner/reviews")}
              className={`flex w-full items-center gap-2.5 rounded-[5px] px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "reviews"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <MessageSquareReply className="h-4 w-4" />
              <span>Customer Reviews</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTab("categories", "/partner/categories")}
              className={`flex w-full items-center justify-between rounded-[5px] px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "categories"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FolderPlus className="h-4 w-4" />
                <span>Add Category</span>
              </span>
              <span className="rounded-[5px] bg-white px-2 py-0.5 text-xs font-bold shadow-2xs">
                {customCategories.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigateTab("products", "/partner/products")}
              className={`flex w-full items-center justify-between rounded-[5px] px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "products" || activeTab === "menu"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <UtensilsCrossed className="h-4 w-4" />
                <span>Add Product</span>
              </span>
              <span className="rounded-[5px] bg-white px-2 py-0.5 text-xs font-bold shadow-2xs">
                {productItems.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigateTab("deals", "/partner/deals")}
              className={`flex w-full items-center justify-between rounded-[5px] px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "deals"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Layers className="h-4 w-4" />
                <span>Add Deal</span>
              </span>
              <span className="rounded-[5px] bg-white px-2 py-0.5 text-xs font-bold shadow-2xs">
                {dealItems.length}
              </span>
            </button>

            <Link
              href="/partner/offers"
              className="flex w-full items-center justify-between rounded-[5px] border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-sm font-bold text-amber-900 transition hover:bg-amber-100"
            >
              <span className="flex items-center gap-2.5">
                <Flame className="h-4 w-4 text-[#E4002B]" />
                <span>Easy Discounts &amp; Offers</span>
              </span>
              <span className="rounded-[5px] bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#E4002B]">
                Easy
              </span>
            </Link>

            <button
              type="button"
              onClick={() => navigateTab("catalog", "/partner/catalog")}
              className={`flex w-full items-center justify-between rounded-[5px] px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "catalog"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ClipboardList className="h-4 w-4" />
                <span>Products &amp; Deals</span>
              </span>
              <span className="rounded-[5px] bg-white px-2 py-0.5 text-xs font-bold shadow-2xs">
                {menuItems.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigateTab("coupons", "/partner/coupons")}
              className={`flex w-full items-center justify-between rounded-[5px] px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "coupons"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Tag className="h-4 w-4" />
                <span>Add Coupon</span>
              </span>
              <span className="rounded-[5px] bg-white px-2 py-0.5 text-xs font-bold shadow-2xs">
                {coupons.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("branding");
                setSidebarOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-[5px] px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "branding"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <ImagePlus className="h-4 w-4" />
              <span>Store Timings &amp; Branding</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTab("account", "/partner/account")}
              className={`flex w-full items-center gap-2.5 rounded-[5px] px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "account"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Account &amp; Security</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTab("subscription", "/partner/subscription")}
              className={`flex w-full items-center gap-2.5 rounded-[5px] px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "subscription"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <CreditCard className="h-4 w-4" />
              <span>Monthly Subscription</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTab("promotions", "/partner/promotions")}
              className={`flex w-full items-center gap-2.5 rounded-[5px] px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "promotions"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <Megaphone className="h-4 w-4" />
              <span>Promotions &amp; Ads</span>
            </button>

            <div className="my-3 border-t border-zinc-100" />

            <Link
              href={`/restaurants/${session.restaurantSlug}`}
              className="flex w-full items-center gap-2.5 rounded-[5px] px-3.5 py-2.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100"
            >
              <ExternalLink className="h-4 w-4" />
              <span>View Storefront</span>
            </Link>

            <Link
              href="/"
              className="flex w-full items-center gap-2.5 rounded-[5px] px-3.5 py-2.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100"
            >
              <Bike className="h-4 w-4" />
              <span>Khaofox Marketplace</span>
            </Link>
          </nav>

        <div className="shrink-0 space-y-1 border-t border-zinc-100 bg-white p-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab("branding");
              setSidebarOpen(false);
              window.setTimeout(() => {
                document
                  .getElementById("delete-restaurant-zone")
                  ?.scrollIntoView({ behavior: "smooth" });
              }, 120);
            }}
            className="flex w-full items-center justify-between rounded-[5px] px-3.5 py-2 text-xs font-semibold text-zinc-600 transition hover:bg-rose-50 hover:text-[#E4002B]"
          >
            <span className="flex items-center gap-2.5">
              <Trash2 className="h-3.5 w-3.5 text-[#E4002B]" />
              <span>Delete Restaurant</span>
            </span>
            {deletionRequest?.status === "pending" && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                Pending
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-[5px] px-3.5 py-2.5 text-sm font-semibold text-[#E4002B] transition hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Mobile/Context Header */}
        <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white px-3 py-2.5 sm:px-4 sm:py-3 lg:px-8">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
                className="shrink-0 rounded-[5px] border border-zinc-200 p-2 text-zinc-700 hover:bg-zinc-50 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-extrabold text-zinc-900 sm:text-lg">
                  {activeTab === "orders"
                    ? "Live Shift Orders"
                    : activeTab === "history"
                    ? "Order History & Search"
                    : activeTab === "reviews"
                    ? "Customer Reviews & Replies"
                    : activeTab === "categories"
                    ? "Add & Manage Categories"
                    : activeTab === "products" || activeTab === "menu"
                    ? "Add & Manage Products"
                    : activeTab === "deals"
                    ? "Add & Manage Deals"
                    : activeTab === "catalog"
                    ? "All Products & Deals"
                    : activeTab === "coupons"
                    ? "Add & Manage Coupons"
                    : activeTab === "branding"
                    ? "Store Timings & Branding"
                    : activeTab === "account"
                    ? "Account & Security"
                    : activeTab === "subscription"
                    ? "Monthly Subscription"
                    : "Promotions & Sponsor Ads"}
                </h1>
                <p className="truncate text-[11px] font-medium text-zinc-500 sm:hidden">
                  {session.restaurantName}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("branding")}
                title="Edit restaurant opening & closing time"
                className="hidden items-center gap-1.5 rounded-[5px] border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-[#E4002B] xl:inline-flex"
              >
                <Clock className="h-3.5 w-3.5 text-[#E4002B]" />
                <span>{formatStoreHours(openingTime, closingTime)}</span>
              </button>

              <button
                type="button"
                disabled={togglingBusy}
                onClick={() => void handleToggleBusyMode()}
                title="Toggle Busy Mode to add temporary extra prep time"
                className={`hidden items-center gap-1.5 rounded-[5px] border px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-50 md:inline-flex ${
                  busyMode
                    ? "border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200"
                    : "border-zinc-200 bg-white text-zinc-700 hover:border-amber-200 hover:bg-amber-50"
                }`}
              >
                <Flame
                  className={`h-3.5 w-3.5 ${
                    busyMode ? "text-amber-600" : "text-zinc-400"
                  }`}
                />
                <span>{busyMode ? `Busy (+${busyExtraMins}m)` : "Busy Mode"}</span>
              </button>

              <button
                type="button"
                disabled={togglingOpen}
                onClick={() => void handleToggleStoreOpen()}
                title={
                  enforceSchedule && isOpen && !liveEffectiveIsOpen
                    ? `Auto-closed by schedule (${formatStoreHours(
                        openingTime,
                        closingTime
                      )})`
                    : "Click to open or close store manually"
                }
                className={`hidden items-center gap-1.5 rounded-[5px] border px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 md:inline-flex ${
                  liveEffectiveIsOpen
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : enforceSchedule && isOpen
                    ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    : "border-rose-200 bg-rose-50 text-[#E4002B] hover:bg-rose-100"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    liveEffectiveIsOpen
                      ? "bg-emerald-500"
                      : enforceSchedule && isOpen
                      ? "bg-amber-500"
                      : "bg-[#E4002B]"
                  }`}
                />
                <span>
                  {liveEffectiveIsOpen
                    ? enforceSchedule
                      ? "Store OPEN (Auto)"
                      : "Store OPEN"
                    : enforceSchedule && isOpen
                    ? "Auto-CLOSED"
                    : "Store CLOSED"}
                </span>
              </button>

              <Link
                href={`/restaurants/${session.restaurantSlug}`}
                aria-label="View Storefront"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-[5px] border border-zinc-200 bg-white px-2.5 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 sm:px-3 sm:py-1.5"
              >
                <ExternalLink className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline">View Storefront</span>
              </Link>
            </div>
          </div>

          {/* Mobile Quick Controls Bar (Store Open/Close + Busy Mode + Timings) */}
          <div className="mt-2.5 grid grid-cols-2 gap-2 md:hidden">
            <button
              type="button"
              disabled={togglingOpen}
              onClick={() => void handleToggleStoreOpen()}
              className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[5px] border px-2.5 py-2 text-xs font-extrabold transition disabled:opacity-50 ${
                liveEffectiveIsOpen
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : enforceSchedule && isOpen
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-rose-200 bg-rose-50 text-[#E4002B]"
              }`}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  liveEffectiveIsOpen
                    ? "bg-emerald-500"
                    : enforceSchedule && isOpen
                    ? "bg-amber-500"
                    : "bg-[#E4002B]"
                }`}
              />
              <span>
                {liveEffectiveIsOpen
                  ? "Store OPEN"
                  : enforceSchedule && isOpen
                  ? "Auto-CLOSED"
                  : "Store CLOSED"}
              </span>
            </button>

            <button
              type="button"
              disabled={togglingBusy}
              onClick={() => void handleToggleBusyMode()}
              className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[5px] border px-2.5 py-2 text-xs font-extrabold transition disabled:opacity-50 ${
                busyMode
                  ? "border-amber-300 bg-amber-100 text-amber-900"
                  : "border-zinc-200 bg-zinc-50 text-zinc-700"
              }`}
            >
              <Flame
                className={`h-3.5 w-3.5 shrink-0 ${
                  busyMode ? "text-amber-600" : "text-zinc-400"
                }`}
              />
              <span>{busyMode ? `Busy +${busyExtraMins}m` : "Busy Mode"}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-4 pb-24 sm:px-4 sm:py-6 lg:px-8 lg:pb-8">

        {/* TAB 1: LIVE SHIFT ORDERS */}
        {activeTab === "orders" && (
          <div>
            {/* Sales Analytics & Top 5 Dishes Card */}
            <PartnerSalesAnalyticsCard />

            {/* Quick Rush-Hour "Out of Stock" Toggle Strip */}
            <div className="mb-4 rounded-[5px] border border-zinc-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-[5px] bg-amber-50 text-amber-700">
                    <UtensilsCrossed className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-xs font-extrabold text-zinc-900">
                      Quick &quot;Out of Stock&quot; Control ({menuItems.filter((m) => !m.isAvailable).length} sold out)
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      1-tap toggle any dish In Stock / Sold Out right from Live Orders.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickStockOpen((p) => !p)}
                  className="rounded-[5px] border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-[#E4002B]"
                >
                  {quickStockOpen ? "Close Stock Panel" : "Quick Stock Toggle"}
                </button>
              </div>
              {quickStockOpen && (
                <div className="border-t border-zinc-100 p-3.5">
                  <input
                    type="search"
                    value={quickStockSearch}
                    onChange={(e) => setQuickStockSearch(e.target.value)}
                    placeholder="Filter dish name (e.g. Biryani, Pizza)..."
                    className="mb-2.5 w-full rounded-[5px] border border-zinc-200 px-3 py-1.5 text-xs outline-none focus:border-[#E4002B]"
                  />
                  <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                    {menuItems
                      .filter(
                        (m) =>
                          !quickStockSearch.trim() ||
                          m.name
                            .toLowerCase()
                            .includes(quickStockSearch.trim().toLowerCase())
                      )
                      .map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void handleToggleAvailability(item)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                            item.isAvailable
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                              : "border-rose-200 bg-rose-50 text-rose-700 line-through hover:bg-rose-100"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              item.isAvailable ? "bg-emerald-500" : "bg-rose-500"
                            }`}
                          />
                          <span>{item.name}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
            {/* Shift Window & Timings Info Banner */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-zinc-200 bg-white px-4 py-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] bg-rose-50 text-[#E4002B]">
                  <Clock className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-zinc-900">
                    Store Timings:{" "}
                    <span className="text-[#E4002B]">
                      {shiftInfo?.hoursLabel ??
                        formatStoreHours(openingTime, closingTime)}
                    </span>
                    {enforceSchedule && (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        Auto-Schedule ON
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {shiftInfo ? (
                      <>
                        Showing real orders since{" "}
                        <strong className="text-zinc-700">
                          {shiftInfo.shiftStartFormatted}
                        </strong>{" "}
                        • Next fresh shift:{" "}
                        <strong className="text-zinc-700">
                          {shiftInfo.nextResetFormatted}
                        </strong>
                      </>
                    ) : (
                      "Live shift orders automatically reset at your opening time every day."
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("branding")}
                  className="inline-flex items-center gap-1.5 rounded-[5px] border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-[#E4002B]"
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>Set Timings</span>
                </button>
                <Link
                  href="/partner/history"
                  onClick={() => setActiveTab("history")}
                  className="inline-flex items-center gap-1.5 rounded-[5px] border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-[#E4002B]"
                >
                  <History className="h-3.5 w-3.5" />
                  <span>All Previous Orders ({totalHistoryCount})</span>
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-[5px] border border-zinc-200 bg-white p-4">
                <p className="text-xs font-medium text-zinc-500">
                  Today&apos;s Shift Orders
                </p>
                <p className="mt-1 text-2xl font-extrabold text-zinc-900">
                  {orders.length}
                </p>
              </div>
              <div className="rounded-[5px] border border-amber-200 bg-white p-4">
                <p className="text-xs font-medium text-amber-700">Pending</p>
                <p className="mt-1 text-2xl font-extrabold text-amber-600">
                  {pendingCount}
                </p>
              </div>
              <div className="rounded-[5px] border border-zinc-200 bg-white p-4">
                <p className="text-xs font-medium text-zinc-500">In Progress</p>
                <p className="mt-1 text-2xl font-extrabold text-[#E4002B]">
                  {activeCount}
                </p>
              </div>
              <div className="rounded-[5px] border border-emerald-200 bg-white p-4">
                <p className="text-xs font-medium text-emerald-700">Delivered</p>
                <p className="mt-1 text-2xl font-extrabold text-emerald-600">
                  {deliveredCount}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:mt-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:gap-2">
                {FILTER_TABS.map((tab) => {
                  const active = statusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`shrink-0 whitespace-nowrap rounded-[5px] px-3 py-1.5 text-xs font-semibold transition sm:px-3.5 ${
                        active
                          ? "bg-[#E4002B] text-white"
                          : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoRefresh((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-[5px] border px-3 py-1.5 text-xs font-semibold transition ${
                    autoRefresh
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-zinc-200 bg-white text-zinc-600"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      autoRefresh ? "animate-pulse bg-emerald-500" : "bg-zinc-400"
                    }`}
                  />
                  <span>Live 15s</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !soundEnabled;
                    setSoundEnabled(next);
                    if (next) playNewOrderChime();
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-[5px] border px-3 py-1.5 text-xs font-semibold transition ${
                    soundEnabled
                      ? "border-amber-200 bg-amber-50 text-[#B45309]"
                      : "border-zinc-200 bg-white text-zinc-500"
                  }`}
                >
                  {soundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  <span>{soundEnabled ? "Sound ON" : "Muted"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleRefreshOrders()}
                  disabled={loadingOrders}
                  className="inline-flex items-center gap-1.5 rounded-[5px] border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingOrders ? "animate-spin" : ""}`}
                  />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {newOrderToast && (
              <div className="mt-4 flex items-center gap-2 rounded-[5px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
                <Bell className="h-4 w-4 text-emerald-600" />
                <span>New order received! Check the list below.</span>
              </div>
            )}

            {ordersError && (
              <p className="mt-4 rounded-[5px] bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                {ordersError}
              </p>
            )}

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {loadingOrders ? (
                <div className="col-span-full flex justify-center py-12">
                  <div className="h-9 w-9 animate-spin rounded-[5px] border-4 border-zinc-200 border-t-[#E4002B]" />
                </div>
              ) : visibleOrders.length === 0 ? (
                <div className="col-span-full rounded-[5px] border border-zinc-200 bg-white p-10 text-center">
                  <p className="text-sm font-semibold text-zinc-700">
                    No new orders in this shift yet.
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {shiftInfo
                      ? `Live shift started at ${shiftInfo.shiftStartFormatted}. Previous shift orders are safely stored in Order History.`
                      : "All previous orders are safely saved in Order History."}
                  </p>
                  {totalHistoryCount > 0 && (
                    <Link
                      href="/partner/history"
                      onClick={() => setActiveTab("history")}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-[5px] bg-rose-50 px-3.5 py-2 text-xs font-bold text-[#E4002B] transition hover:bg-rose-100"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>Search {totalHistoryCount} Saved Previous Orders</span>
                    </Link>
                  )}
                </div>
              ) : (
                visibleOrders.map((order) => {
                  const badge = STATUS_BADGES[order.status] ?? {
                    label: order.status,
                    style: "bg-zinc-100 text-zinc-700",
                  };

                  return (
                    <article
                      key={order.id}
                      className="flex flex-col justify-between rounded-[5px] border border-zinc-200 bg-white p-4 shadow-2xs"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-sm font-extrabold text-zinc-900">
                              {order.orderCode}
                            </span>
                            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-500">
                              <Clock className="h-3 w-3" />
                              <span>
                                {new Date(order.createdAt).toLocaleString()}
                              </span>
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              disabled={togglingSaveOrderId === order.id}
                              onClick={() => void handleToggleSaveOrder(order)}
                              title={
                                order.isSaved
                                  ? "Remove from Saved Orders"
                                  : "Save / Bookmark Order"
                              }
                              aria-label={
                                order.isSaved ? "Unsave order" : "Save order"
                              }
                              className={`rounded-[5px] border p-1 transition disabled:opacity-50 ${
                                order.isSaved
                                  ? "border-amber-300 bg-amber-50 text-amber-600"
                                  : "border-zinc-200 bg-white text-zinc-400 hover:border-amber-200 hover:text-amber-600"
                              }`}
                            >
                              <Bookmark
                                className={`h-3.5 w-3.5 ${
                                  order.isSaved ? "fill-amber-500" : ""
                                }`}
                              />
                            </button>
                            <span
                              className={`shrink-0 rounded-[5px] px-2 py-0.5 text-[10px] font-bold ${badge.style}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-y border-zinc-100 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {order.paymentMethod === "easypaisa" ? (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                                EasyPaisa
                              </span>
                            ) : order.paymentMethod === "jazzcash" ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                                JazzCash
                              </span>
                            ) : (
                              <span className="text-[11px] font-medium text-zinc-500">
                                Cash on Delivery
                              </span>
                            )}
                            {order.paymentTid && (
                              <span className="font-mono text-[10px] font-bold text-zinc-700">
                                TID: {order.paymentTid}
                              </span>
                            )}
                            {order.paymentProofUrl && (
                              <button
                                type="button"
                                onClick={() => setProofModalOrder(order)}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100"
                              >
                                <Eye className="h-3 w-3" />
                                Proof
                              </button>
                            )}
                          </div>
                          <span className="text-base font-extrabold text-[#E4002B]">
                            Rs. {order.totalPkr.toLocaleString()}
                          </span>
                        </div>

                        <div className="mt-2.5 space-y-1 rounded-[5px] bg-zinc-50 p-2.5 text-xs text-zinc-700">
                          <p className="truncate font-bold text-zinc-900">
                            {order.customerName}
                          </p>
                          <p className="flex items-center gap-1 text-zinc-600">
                            <Phone className="h-3 w-3 shrink-0" />
                            <span>{order.customerPhone}</span>
                          </p>
                          <p className="flex items-start gap-1 text-zinc-600">
                            <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#E4002B]" />
                            <span className="line-clamp-2">
                              {order.deliveryAddress}
                            </span>
                          </p>
                          {(order.distanceKm !== null ||
                            order.packagingFeePkr > 0 ||
                            order.scheduledFor) && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {order.scheduledFor && (
                                <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-800">
                                  Pre-Order:{" "}
                                  {new Date(order.scheduledFor).toLocaleString("en-PK", {
                                    timeZone: "Asia/Karachi",
                                    day: "2-digit",
                                    month: "short",
                                    hour: "numeric",
                                    minute: "2-digit",
                                    hour12: true,
                                  })}
                                </span>
                              )}
                              {order.distanceKm !== null && (
                                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                                  ~{order.distanceKm} km away
                                </span>
                              )}
                              {order.packagingFeePkr > 0 && (
                                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                  Packing Rs. {order.packagingFeePkr}
                                </span>
                              )}
                            </div>
                          )}
                          {order.notes && (
                            <p className="line-clamp-2 text-[11px] text-zinc-500">
                              Note: <em>{order.notes}</em>
                            </p>
                          )}
                          {order.status === "cancelled" && order.cancelReason && (
                            <p className="rounded bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700">
                              Cancel Reason: {order.cancelReason}
                            </p>
                          )}
                        </div>

                        <ul className="mt-2.5 space-y-1 text-xs text-zinc-800">
                          {order.items.map((item, idx) => (
                            <li
                              key={`${order.id}-item-${idx}`}
                              className="flex justify-between gap-2"
                            >
                              <span className="truncate">
                                <strong>{item.quantity}x</strong> {item.itemName}
                              </span>
                              <span className="shrink-0 font-semibold text-zinc-500">
                                Rs.{" "}
                                {(
                                  item.unitPricePkr * item.quantity
                                ).toLocaleString()}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-100 pt-3">
                        {order.status === "pending" && (
                          <button
                            type="button"
                            disabled={updatingOrderId === order.id}
                            onClick={() =>
                              handleStatusChange(order.id, "accepted")
                            }
                            className="rounded-[5px] bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            Accept Order
                          </button>
                        )}
                        {(order.status === "pending" ||
                          order.status === "accepted") && (
                          <button
                            type="button"
                            disabled={updatingOrderId === order.id}
                            onClick={() =>
                              handleStatusChange(order.id, "preparing")
                            }
                            className="rounded-[5px] bg-purple-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-purple-700 disabled:opacity-50"
                          >
                            Start Preparing
                          </button>
                        )}
                        {order.status === "preparing" && (
                          <button
                            type="button"
                            disabled={updatingOrderId === order.id}
                            onClick={() =>
                              handleStatusChange(order.id, "out_for_delivery")
                            }
                            className="rounded-[5px] bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                          >
                            Out for Delivery
                          </button>
                        )}
                        {order.status !== "delivered" &&
                          order.status !== "cancelled" && (
                            <>
                              <button
                                type="button"
                                disabled={updatingOrderId === order.id}
                                onClick={() =>
                                  handleStatusChange(order.id, "delivered")
                                }
                                className="rounded-[5px] bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                Mark Delivered
                              </button>
                              <button
                                type="button"
                                disabled={updatingOrderId === order.id}
                                onClick={() => {
                                  setCancelModalOrder(order);
                                  setCancelReason("");
                                }}
                                className="rounded-[5px] border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 1B: ORDER HISTORY, SEARCH & SAVED ARCHIVE */}
        {activeTab === "history" && (
          <div className="space-y-5">
            {/* Summary KPIs */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-[5px] border border-zinc-200 bg-white p-4">
                <p className="text-xs font-medium text-zinc-500">
                  Matched Orders
                </p>
                <p className="mt-1 text-2xl font-extrabold text-zinc-900">
                  {historySummary.totalOrders}
                </p>
              </div>
              <div className="rounded-[5px] border border-rose-200 bg-white p-4">
                <p className="text-xs font-medium text-[#E4002B]">
                  Total Sales
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#E4002B]">
                  Rs. {historySummary.totalRevenuePkr.toLocaleString()}
                </p>
              </div>
              <div className="rounded-[5px] border border-emerald-200 bg-white p-4">
                <p className="text-xs font-medium text-emerald-700">
                  Delivered
                </p>
                <p className="mt-1 text-2xl font-extrabold text-emerald-600">
                  {historySummary.deliveredCount}
                </p>
              </div>
              <div className="rounded-[5px] border border-amber-200 bg-white p-4">
                <p className="text-xs font-medium text-amber-700">
                  Saved / Bookmarked
                </p>
                <p className="mt-1 text-2xl font-extrabold text-amber-600">
                  {historySummary.savedCount}
                </p>
              </div>
            </div>

            {/* Search & Filter Controls */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadOrderHistory();
              }}
              className="space-y-3 rounded-[5px] border border-zinc-200 bg-white p-4 shadow-2xs"
            >
              <div className="grid gap-3 md:grid-cols-12">
                <div className="relative md:col-span-5">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="search"
                    value={historyQuery}
                    onChange={(e) => setHistoryQuery(e.target.value)}
                    placeholder="Search Order Code (CB-0001...), Name, Phone, Address, Dish..."
                    className="w-full rounded-[5px] border border-zinc-200 py-2 pr-3 pl-9 text-xs outline-none focus:border-[#E4002B] sm:text-sm"
                  />
                </div>

                <div className="md:col-span-2">
                  <select
                    value={historyStatus}
                    onChange={(e) => {
                      const next = e.target.value;
                      setHistoryStatus(next);
                      void loadOrderHistory({ status: next });
                    }}
                    className="w-full rounded-[5px] border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 outline-none focus:border-[#E4002B] sm:text-sm"
                  >
                    <option value="all">All Statuses</option>
                    <option value="pending">Pending</option>
                    <option value="accepted">Accepted</option>
                    <option value="preparing">Preparing</option>
                    <option value="out_for_delivery">Out for Delivery</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div className="relative md:col-span-2">
                  <Calendar className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="date"
                    aria-label="From date"
                    value={historyFrom}
                    onChange={(e) => {
                      const next = e.target.value;
                      setHistoryFrom(next);
                      void loadOrderHistory({ from: next });
                    }}
                    className="w-full rounded-[5px] border border-zinc-200 py-2 pr-2 pl-8 text-xs outline-none focus:border-[#E4002B]"
                  />
                </div>

                <div className="relative md:col-span-2">
                  <Calendar className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="date"
                    aria-label="To date"
                    value={historyTo}
                    onChange={(e) => {
                      const next = e.target.value;
                      setHistoryTo(next);
                      void loadOrderHistory({ to: next });
                    }}
                    className="w-full rounded-[5px] border border-zinc-200 py-2 pr-2 pl-8 text-xs outline-none focus:border-[#E4002B]"
                  />
                </div>

                <div className="md:col-span-1">
                  <button
                    type="submit"
                    disabled={historyLoading}
                    className="w-full rounded-[5px] bg-[#E4002B] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
                  >
                    Find
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !historySavedOnly;
                      setHistorySavedOnly(next);
                      void loadOrderHistory({ savedOnly: next });
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-[5px] border px-3 py-1.5 text-xs font-semibold transition ${
                      historySavedOnly
                        ? "border-amber-300 bg-amber-50 text-amber-800"
                        : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    <Bookmark
                      className={`h-3.5 w-3.5 ${
                        historySavedOnly ? "fill-amber-500 text-amber-600" : ""
                      }`}
                    />
                    <span>Saved Orders Only</span>
                  </button>

                  {(historyQuery ||
                    historyStatus !== "all" ||
                    historyFrom ||
                    historyTo ||
                    historySavedOnly) && (
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryQuery("");
                        setHistoryStatus("all");
                        setHistoryFrom("");
                        setHistoryTo("");
                        setHistorySavedOnly(false);
                        void loadOrderHistory({
                          q: "",
                          status: "all",
                          from: "",
                          to: "",
                          savedOnly: false,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-[5px] border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Clear Filters</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void loadOrderHistory()}
                    disabled={historyLoading}
                    className="inline-flex items-center gap-1.5 rounded-[5px] border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        historyLoading ? "animate-spin" : ""
                      }`}
                    />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    disabled={historyOrders.length === 0}
                    onClick={handleExportHistoryCsv}
                    className="inline-flex items-center gap-1.5 rounded-[5px] bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-zinc-800 disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Save CSV</span>
                  </button>
                </div>
              </div>
            </form>

            {historyError && (
              <p className="rounded-[5px] bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                {historyError}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {historyLoading ? (
                <div className="col-span-full flex justify-center py-12">
                  <div className="h-9 w-9 animate-spin rounded-[5px] border-4 border-zinc-200 border-t-[#E4002B]" />
                </div>
              ) : historyOrders.length === 0 ? (
                <div className="col-span-full rounded-[5px] border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
                  No matching orders found in saved history.
                </div>
              ) : (
                historyOrders.map((order) => {
                  const badge = STATUS_BADGES[order.status] ?? {
                    label: order.status,
                    style: "bg-zinc-100 text-zinc-700",
                  };

                  return (
                    <article
                      key={`hist-${order.id}`}
                      className="flex flex-col justify-between rounded-[5px] border border-zinc-200 bg-white p-4 shadow-2xs"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-sm font-extrabold text-zinc-900">
                              {order.orderCode}
                            </span>
                            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-500">
                              <Clock className="h-3 w-3" />
                              <span>
                                {new Date(order.createdAt).toLocaleString(
                                  "en-PK",
                                  { timeZone: "Asia/Karachi" }
                                )}
                              </span>
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              disabled={togglingSaveOrderId === order.id}
                              onClick={() => void handleToggleSaveOrder(order)}
                              title={
                                order.isSaved
                                  ? "Saved Order (click to unsave)"
                                  : "Save / Bookmark Order"
                              }
                              aria-label={
                                order.isSaved ? "Unsave order" : "Save order"
                              }
                              className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 text-[10px] font-bold transition disabled:opacity-50 ${
                                order.isSaved
                                  ? "border-amber-300 bg-amber-50 text-amber-700"
                                  : "border-zinc-200 bg-white text-zinc-500 hover:border-amber-200 hover:text-amber-700"
                              }`}
                            >
                              <Bookmark
                                className={`h-3 w-3 ${
                                  order.isSaved ? "fill-amber-500" : ""
                                }`}
                              />
                              <span>{order.isSaved ? "Saved" : "Save"}</span>
                            </button>
                            <span
                              className={`shrink-0 rounded-[5px] px-2 py-0.5 text-[10px] font-bold ${badge.style}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-y border-zinc-100 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {order.paymentMethod === "easypaisa" ? (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                                EasyPaisa
                              </span>
                            ) : order.paymentMethod === "jazzcash" ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                                JazzCash
                              </span>
                            ) : (
                              <span className="text-[11px] font-medium text-zinc-500">
                                Cash on Delivery
                              </span>
                            )}
                            {order.promoCode && (
                              <span className="text-[11px] font-medium text-zinc-500">
                                • {order.promoCode}
                              </span>
                            )}
                            {order.paymentTid && (
                              <span className="font-mono text-[10px] font-bold text-zinc-700">
                                TID: {order.paymentTid}
                              </span>
                            )}
                            {order.paymentProofUrl && (
                              <button
                                type="button"
                                onClick={() => setProofModalOrder(order)}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100"
                              >
                                <Eye className="h-3 w-3" />
                                Proof
                              </button>
                            )}
                          </div>
                          <span className="text-base font-extrabold text-[#E4002B]">
                            Rs. {order.totalPkr.toLocaleString()}
                          </span>
                        </div>

                        <div className="mt-2.5 space-y-1 rounded-[5px] bg-zinc-50 p-2.5 text-xs text-zinc-700">
                          <p className="truncate font-bold text-zinc-900">
                            {order.customerName}
                          </p>
                          <p className="flex items-center gap-1 text-zinc-600">
                            <Phone className="h-3 w-3 shrink-0" />
                            <span>{order.customerPhone}</span>
                          </p>
                          <p className="flex items-start gap-1 text-zinc-600">
                            <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#E4002B]" />
                            <span className="line-clamp-2">
                              {order.deliveryAddress}
                            </span>
                          </p>
                          {(order.distanceKm !== null ||
                            order.packagingFeePkr > 0 ||
                            order.scheduledFor) && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {order.scheduledFor && (
                                <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-800">
                                  Pre-Order:{" "}
                                  {new Date(order.scheduledFor).toLocaleString("en-PK", {
                                    timeZone: "Asia/Karachi",
                                    day: "2-digit",
                                    month: "short",
                                    hour: "numeric",
                                    minute: "2-digit",
                                    hour12: true,
                                  })}
                                </span>
                              )}
                              {order.distanceKm !== null && (
                                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                                  ~{order.distanceKm} km away
                                </span>
                              )}
                              {order.packagingFeePkr > 0 && (
                                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                  Packing Rs. {order.packagingFeePkr}
                                </span>
                              )}
                            </div>
                          )}
                          {order.notes && (
                            <p className="line-clamp-2 text-[11px] text-zinc-500">
                              Note: <em>{order.notes}</em>
                            </p>
                          )}
                          {order.status === "cancelled" && order.cancelReason && (
                            <p className="rounded bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700">
                              Cancel Reason: {order.cancelReason}
                            </p>
                          )}
                        </div>

                        <ul className="mt-2.5 space-y-1 text-xs text-zinc-800">
                          {order.items.map((item, idx) => (
                            <li
                              key={`hist-${order.id}-item-${idx}`}
                              className="flex justify-between gap-2"
                            >
                              <span className="truncate">
                                <strong>{item.quantity}x</strong> {item.itemName}
                              </span>
                              <span className="shrink-0 font-semibold text-zinc-500">
                                Rs.{" "}
                                {(
                                  item.unitPricePkr * item.quantity
                                ).toLocaleString()}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 2: STORE TIMINGS, LOGO, BANNER & DEALS */}
        {activeTab === "reviews" && (
          <PartnerReviewsPanel restaurantName={session.restaurantName} />
        )}

        {activeTab === "account" && (
          <PartnerAccountPanel
            initialEmail={partnerEmail}
            restaurantName={session.restaurantName}
            taxDeclaration={taxDeclaration}
            onEmailUpdated={(nextEmail) => setPartnerEmail(nextEmail)}
          />
        )}

        {activeTab === "branding" && (
          <form
            onSubmit={handleSaveProfile}
            className="mx-auto max-w-3xl space-y-6 rounded-[5px] border border-zinc-200 bg-white p-6 shadow-2xs"
          >
            {/* Store Opening & Closing Timings Card */}
            <div className="space-y-4 rounded-[5px] border border-rose-200/80 bg-rose-50/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-zinc-900">
                    <Clock className="h-4 w-4 text-[#E4002B]" />
                    <span>Restaurant Opening &amp; Closing Timings</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-600">
                    Shown live to customers on homepage &amp; menu. Live Shift
                    Orders automatically reset at your opening time every day
                    (e.g. 11:00 AM – 1:00 AM overnight supported).
                  </p>
                </div>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-extrabold text-[#E4002B] shadow-2xs">
                  {formatStoreHours(openingTime, closingTime)}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="prof-opening-time"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    Opening Time ({formatTime12h(openingTime)})
                  </label>
                  <input
                    id="prof-opening-time"
                    type="time"
                    required
                    value={openingTime}
                    onChange={(e) => setOpeningTime(e.target.value)}
                    className="mt-1 w-full rounded-[5px] border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#E4002B]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prof-closing-time"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    Closing Time ({formatTime12h(closingTime)})
                  </label>
                  <input
                    id="prof-closing-time"
                    type="time"
                    required
                    value={closingTime}
                    onChange={(e) => setClosingTime(e.target.value)}
                    className="mt-1 w-full rounded-[5px] border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#E4002B]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="prof-last-order-time"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    Last Order Accept Time{" "}
                    {lastOrderTime ? `(${formatTime12h(lastOrderTime)})` : "(Optional)"}
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      id="prof-last-order-time"
                      type="time"
                      value={lastOrderTime}
                      onChange={(e) => setLastOrderTime(e.target.value)}
                      className="w-full rounded-[5px] border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#E4002B]"
                    />
                    {lastOrderTime && (
                      <button
                        type="button"
                        onClick={() => setLastOrderTime("")}
                        className="shrink-0 rounded-[5px] border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Customers cannot place instant orders after this cutoff time (even before closing).
                  </p>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-[5px] border border-zinc-200 bg-white p-3">
                <input
                  type="checkbox"
                  checked={enforceSchedule}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setEnforceSchedule(checked);
                    if (checked) setIsOpen(true);
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-[#E4002B] focus:ring-[#E4002B]"
                />
                <span className="text-xs text-zinc-700">
                  <strong className="block text-zinc-900">
                    Auto-open &amp; auto-close store on schedule (PKT)
                  </strong>
                  When checked, your store automatically opens at{" "}
                  <strong>{formatTime12h(openingTime)}</strong> and closes at{" "}
                  <strong>{formatTime12h(closingTime)}</strong> every day (Pakistan Time).
                  {currentPktLabel && (
                    <span
                      className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        liveEffectiveIsOpen
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-[#E4002B]"
                      }`}
                    >
                      <span>Now (PKT): {currentPktLabel}</span>
                      <span>•</span>
                      <span>
                        {liveEffectiveIsOpen
                          ? "Currently OPEN"
                          : enforceSchedule && isOpen
                          ? `Auto-CLOSED (Opens ${formatTime12h(openingTime)})`
                          : "Manually CLOSED"}
                      </span>
                    </span>
                  )}
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={savingTimings}
                  onClick={() => void handleSaveTimingsQuick()}
                  className="rounded-[5px] bg-zinc-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-zinc-800 disabled:opacity-50"
                >
                  {savingTimings ? "Saving Timings..." : "Save Timings Now"}
                </button>
                {timingsNotice && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {timingsNotice}
                  </span>
                )}
              </div>
            </div>

            <div>
              <h2 className="text-lg font-bold text-zinc-900">
                Restaurant Logo, Banner &amp; Deals
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                Upload your restaurant logo and cover banner (PNG/JPG/WebP, max
                750 KB) and set your active deal badge.
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              {/* Logo Upload Dropzone */}
              <div>
                <span className="block text-xs font-semibold text-zinc-700">
                  Restaurant Logo (Square)
                </span>
                <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-[5px] border-2 border-dashed border-zinc-300 bg-zinc-50 p-5 text-center transition hover:border-[#E4002B] hover:bg-rose-50/30">
                  {logoUrl ? (
                    <Image
                      src={logoUrl}
                      alt="Logo preview"
                      width={96}
                      height={96}
                      unoptimized
                      className="h-24 w-24 rounded-[5px] object-cover shadow-xs"
                    />
                  ) : (
                    <>
                      <UploadCloud className="h-7 w-7 text-[#E4002B]" />
                      <span className="mt-2 text-xs font-bold text-zinc-800">
                        Click to upload Logo
                      </span>
                      <span className="mt-0.5 text-[11px] text-zinc-500">
                        Auto-compressed • PNG, JPG, WebP (up to 15MB)
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoUpload}
                    className="sr-only"
                  />
                </label>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoUrl(null)}
                    className="mt-2 text-xs font-semibold text-zinc-500 hover:text-rose-600"
                  >
                    Remove logo
                  </button>
                )}
              </div>

              {/* Banner Upload Dropzone */}
              <div>
                <span className="block text-xs font-semibold text-zinc-700">
                  Cover Banner (Wide)
                </span>
                <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-[5px] border-2 border-dashed border-zinc-300 bg-zinc-50 p-5 text-center transition hover:border-[#E4002B] hover:bg-rose-50/30">
                  {bannerUrl ? (
                    <Image
                      src={bannerUrl}
                      alt="Banner preview"
                      width={320}
                      height={96}
                      unoptimized
                      className="h-24 w-full rounded-[5px] object-cover shadow-xs"
                    />
                  ) : (
                    <>
                      <ImagePlus className="h-7 w-7 text-[#E4002B]" />
                      <span className="mt-2 text-xs font-bold text-zinc-800">
                        Click to upload Cover Banner
                      </span>
                      <span className="mt-0.5 text-[11px] text-zinc-500">
                        Auto-compressed • PNG, JPG, WebP (up to 15MB)
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleBannerUpload}
                    className="sr-only"
                  />
                </label>
                {bannerUrl && (
                  <button
                    type="button"
                    onClick={() => setBannerUrl(null)}
                    className="mt-2 text-xs font-semibold text-zinc-500 hover:text-rose-600"
                  >
                    Remove banner
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="prof-offer"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Deal / Offer Badge
                </label>
                <div className="relative mt-1">
                  <Tag className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="prof-offer"
                    type="text"
                    maxLength={120}
                    value={offerText}
                    onChange={(e) => setOfferText(e.target.value)}
                    placeholder="e.g. Free Delivery"
                    className="w-full rounded-[5px] border border-zinc-200 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#E4002B]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="prof-phone"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Registered Shop WhatsApp (Order Alerts)
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  required
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03XXXXXXXXX"
                  className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-emerald-200 bg-emerald-50/70 px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold text-emerald-800">
                      Official WhatsApp Order Alerts: ACTIVE
                    </p>
                    <p className="text-[10px] text-emerald-700">
                      Every new order auto-alerts this registered WhatsApp number.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={testingWaAlert}
                    onClick={async () => {
                      setWaAlertError(null);
                      setWaAlertNotice(null);
                      setTestingWaAlert(true);
                      try {
                        const res = await fetch("/api/partner/test-whatsapp-alert", {
                          method: "POST",
                        });
                        const data = (await res.json()) as {
                          ok?: boolean;
                          sentTo?: string;
                          error?: string;
                        };
                        if (!res.ok || !data.ok) {
                          setWaAlertError(data.error ?? "Could not send test alert.");
                          return;
                        }
                        setWaAlertNotice(
                          `Test order alert sent to ${data.sentTo ?? phone}! Check WhatsApp.`
                        );
                      } catch {
                        setWaAlertError("Network error while sending test alert.");
                      } finally {
                        setTestingWaAlert(false);
                      }
                    }}
                    className="shrink-0 rounded-[5px] bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {testingWaAlert ? "Sending..." : "Test Alert"}
                  </button>
                </div>
                {waAlertNotice && (
                  <p className="mt-1.5 text-[11px] font-semibold text-emerald-700">
                    {waAlertNotice}
                  </p>
                )}
                {waAlertError && (
                  <p className="mt-1.5 text-[11px] font-semibold text-rose-600">
                    {waAlertError}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="prof-time"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Delivery Time (mins)
                </label>
                <input
                  id="prof-time"
                  type="number"
                  min={10}
                  max={120}
                  required
                  value={deliveryTimeMins}
                  onChange={(e) =>
                    setDeliveryTimeMins(Number(e.target.value) || 30)
                  }
                  className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                />
              </div>

              <div>
                <label
                  htmlFor="prof-fee"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Delivery Fee (Rs. — 0 = Free)
                </label>
                <input
                  id="prof-fee"
                  type="number"
                  min={0}
                  max={2000}
                  value={deliveryFeePkr}
                  onChange={(e) =>
                    setDeliveryFeePkr(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                />
              </div>

              <div>
                <label
                  htmlFor="prof-min-order"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Minimum Order (Rs. — 0 = None)
                </label>
                <input
                  id="prof-min-order"
                  type="number"
                  min={0}
                  max={20000}
                  value={minOrderPkr}
                  onChange={(e) =>
                    setMinOrderPkr(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                />
              </div>

              <div>
                <label
                  htmlFor="prof-free-delivery-min"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Free Delivery Above (Rs. — 0 = Off)
                </label>
                <input
                  id="prof-free-delivery-min"
                  type="number"
                  min={0}
                  max={50000}
                  value={freeDeliveryMinPkr}
                  onChange={(e) =>
                    setFreeDeliveryMinPkr(Math.max(0, Number(e.target.value) || 0))
                  }
                  placeholder="e.g. 1500"
                  className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Customers see a live progress bar at checkout when set.
                </p>
              </div>
            </div>

            {/* Smart Delivery Rules: Modes, Packaging, Distance-Based KM Pricing & Busy Mode */}
            <div className="space-y-4 rounded-[5px] border border-zinc-200 bg-zinc-50/70 p-4">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-zinc-900">
                  <Package className="h-4 w-4 text-[#E4002B]" />
                  <span>Delivery Modes, Packaging, KM Rates &amp; Busy Mode</span>
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Control Delivery/Self-Pickup availability, box packaging charges, distance-based delivery fees, and rush-hour prep time.
                </p>
              </div>

              {/* Delivery / Pickup Toggles + Packaging Fee */}
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-[5px] border border-zinc-200 bg-white px-3 py-2.5">
                  <div>
                    <span className="block text-xs font-bold text-zinc-900">
                      Home Delivery
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      {deliveryEnabled ? "Accepting delivery" : "Paused"}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={deliveryEnabled}
                    onChange={(e) => {
                      const next = e.target.checked;
                      if (!next && !pickupEnabled) {
                        setProfileError("Keep at least Delivery or Self-Pickup enabled.");
                        return;
                      }
                      setDeliveryEnabled(next);
                    }}
                    className="h-4 w-4 accent-[#E4002B]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-[5px] border border-zinc-200 bg-white px-3 py-2.5">
                  <div>
                    <span className="block text-xs font-bold text-zinc-900">
                      Self-Pickup
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      {pickupEnabled ? "Counter pickup ON" : "Disabled"}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={pickupEnabled}
                    onChange={(e) => {
                      const next = e.target.checked;
                      if (!next && !deliveryEnabled) {
                        setProfileError("Keep at least Delivery or Self-Pickup enabled.");
                        return;
                      }
                      setPickupEnabled(next);
                    }}
                    className="h-4 w-4 accent-[#E4002B]"
                  />
                </label>

                <div className="rounded-[5px] border border-zinc-200 bg-white px-3 py-2">
                  <label
                    htmlFor="prof-packaging"
                    className="block text-[11px] font-bold text-zinc-700"
                  >
                    Packaging / Box Fee (Rs.)
                  </label>
                  <input
                    id="prof-packaging"
                    type="number"
                    min={0}
                    max={500}
                    value={packagingFeePkr}
                    onChange={(e) =>
                      setPackagingFeePkr(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="mt-1 w-full rounded border border-zinc-200 px-2.5 py-1 text-sm outline-none focus:border-[#E4002B]"
                  />
                </div>
              </div>

              {/* Distance-Based KM Pricing + Max Radius */}
              <div className="rounded-[5px] border border-zinc-200 bg-white p-3.5">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <span className="block text-xs font-extrabold text-zinc-900">
                      Distance-Based KM Delivery Fee &amp; Max Radius
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      Auto-calculates extra delivery charges for farther villages/areas using your GPS pin below.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={distancePricingEnabled}
                    onChange={(e) => setDistancePricingEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#E4002B]"
                  />
                </label>

                {distancePricingEnabled && (latitude === null || longitude === null) && (
                  <p className="mt-2 rounded bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800">
                    Tip: Please tap &quot;Fetch Live Location&quot; on the map below so your restaurant GPS pin is saved for KM calculation.
                  </p>
                )}

                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="prof-base-km"
                      className="block text-[11px] font-bold text-zinc-700"
                    >
                      Base Distance Included (km)
                    </label>
                    <input
                      id="prof-base-km"
                      type="number"
                      step="0.5"
                      min={0}
                      max={50}
                      value={baseDeliveryKm}
                      onChange={(e) =>
                        setBaseDeliveryKm(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="mt-1 w-full rounded border border-zinc-200 px-2.5 py-1.5 text-sm outline-none focus:border-[#E4002B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prof-per-km"
                      className="block text-[11px] font-bold text-zinc-700"
                    >
                      Extra Fee per KM (Rs.)
                    </label>
                    <input
                      id="prof-per-km"
                      type="number"
                      min={0}
                      max={500}
                      value={perKmFeePkr}
                      onChange={(e) =>
                        setPerKmFeePkr(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="mt-1 w-full rounded border border-zinc-200 px-2.5 py-1.5 text-sm outline-none focus:border-[#E4002B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prof-max-km"
                      className="block text-[11px] font-bold text-zinc-700"
                    >
                      Max Delivery Radius (km — 0 = No limit)
                    </label>
                    <input
                      id="prof-max-km"
                      type="number"
                      step="0.5"
                      min={0}
                      max={100}
                      value={maxDeliveryKm}
                      onChange={(e) =>
                        setMaxDeliveryKm(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="mt-1 w-full rounded border border-zinc-200 px-2.5 py-1.5 text-sm outline-none focus:border-[#E4002B]"
                    />
                  </div>
                </div>

                {(distancePricingEnabled || maxDeliveryKm > 0) && (
                  <p className="mt-2.5 rounded bg-zinc-50 px-2.5 py-1.5 text-[11px] font-medium text-zinc-600">
                    Preview:{" "}
                    {distancePricingEnabled && perKmFeePkr > 0 ? (
                      <>
                        Up to <strong>{baseDeliveryKm} km</strong> = Rs. {deliveryFeePkr} •{" "}
                        <strong>{(baseDeliveryKm + 2).toFixed(1)} km</strong> = Rs.{" "}
                        {deliveryFeePkr + perKmFeePkr * 2}
                      </>
                    ) : (
                      <>Fixed delivery fee Rs. {deliveryFeePkr}</>
                    )}
                    {maxDeliveryKm > 0 && (
                      <> • Orders beyond <strong>{maxDeliveryKm} km</strong> blocked</>
                    )}
                    {freeDeliveryMinPkr > 0 && (
                      <> • <strong>FREE</strong> on Rs. {freeDeliveryMinPkr.toLocaleString()}+</>
                    )}
                  </p>
                )}
              </div>

              {/* Busy Mode Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-amber-200 bg-amber-50/70 p-3.5">
                <div>
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
                    <Flame className="h-3.5 w-3.5 text-amber-600" />
                    <span>Busy Mode (Rush Hour Extra Time)</span>
                  </span>
                  <span className="mt-0.5 block text-[11px] text-amber-800">
                    Adds temporary extra prep time without closing your store (live for customers).
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setBusyExtraMins(mins)}
                      className={`rounded px-2.5 py-1 text-xs font-bold transition ${
                        busyExtraMins === mins
                          ? "bg-amber-600 text-white"
                          : "border border-amber-200 bg-white text-amber-900 hover:bg-amber-100"
                      }`}
                    >
                      +{mins}m
                    </button>
                  ))}
                  <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded border border-amber-300 bg-white px-2.5 py-1 text-xs font-bold text-amber-950">
                    <input
                      type="checkbox"
                      checked={busyMode}
                      onChange={(e) => setBusyMode(e.target.checked)}
                      className="h-3.5 w-3.5 accent-amber-600"
                    />
                    <span>{busyMode ? "ON" : "OFF"}</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Live GPS Map Pin & Address */}
            <div className="space-y-2.5 rounded-[5px] border border-zinc-200 bg-zinc-50/70 p-4">
              <label
                htmlFor="prof-address"
                className="block text-xs font-bold text-zinc-800"
              >
                Restaurant Live GPS Location &amp; Full Address
              </label>
              <LocationPickerMap
                areaSlug={areaSlug}
                latitude={latitude}
                longitude={longitude}
                onLocationChange={(loc) => {
                  setLatitude(loc.latitude);
                  setLongitude(loc.longitude);
                  if (loc.address) {
                    setFullAddress(loc.address);
                  }
                }}
              />
              <textarea
                id="prof-address"
                rows={2}
                maxLength={400}
                value={fullAddress}
                onChange={(e) => setFullAddress(e.target.value)}
                placeholder="Click 'Fetch Live Location' or pin your restaurant on the map..."
                className="w-full rounded-[5px] border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
              />
            </div>

            {/* Online Payments (EasyPaisa / JazzCash) — ONLY visible when Super Admin enables it! */}
            {onlinePaymentAllowed && (
              <div className="space-y-3 rounded-[5px] border border-emerald-200 bg-emerald-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-zinc-900">
                      <CreditCard className="h-4 w-4 text-emerald-600" />
                      <span>EasyPaisa / JazzCash Online Payments</span>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        Admin Enabled
                      </span>
                    </h3>
                    <p className="mt-0.5 text-[11px] text-zinc-600">
                      Cash on Delivery stays active by default. Turn this ON to
                      also accept EasyPaisa / JazzCash transfers with TID or
                      screenshot proof at checkout.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={onlinePaymentEnabled}
                    onClick={() => setOnlinePaymentEnabled((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                      onlinePaymentEnabled ? "bg-emerald-600" : "bg-zinc-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        onlinePaymentEnabled
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {onlinePaymentEnabled && (
                  <div className="grid gap-3 pt-1 sm:grid-cols-2">
                    <div className="space-y-2 rounded-[5px] border border-emerald-200/80 bg-white p-3">
                      <p className="text-xs font-extrabold text-emerald-700">
                        EasyPaisa Account
                      </p>
                      <input
                        type="text"
                        maxLength={30}
                        value={easypaisaNumber}
                        onChange={(e) => setEasypaisaNumber(e.target.value)}
                        placeholder="03XX-XXXXXXX"
                        className="w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-xs outline-none focus:border-emerald-500"
                      />
                      <input
                        type="text"
                        maxLength={80}
                        value={easypaisaTitle}
                        onChange={(e) => setEasypaisaTitle(e.target.value)}
                        placeholder="Account Title (e.g. Muhammad Ali)"
                        className="w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-xs outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div className="space-y-2 rounded-[5px] border border-amber-200/80 bg-white p-3">
                      <p className="text-xs font-extrabold text-amber-800">
                        JazzCash Account
                      </p>
                      <input
                        type="text"
                        maxLength={30}
                        value={jazzcashNumber}
                        onChange={(e) => setJazzcashNumber(e.target.value)}
                        placeholder="03XX-XXXXXXX"
                        className="w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-xs outline-none focus:border-amber-500"
                      />
                      <input
                        type="text"
                        maxLength={80}
                        value={jazzcashTitle}
                        onChange={(e) => setJazzcashTitle(e.target.value)}
                        placeholder="Account Title (e.g. Muhammad Ali)"
                        className="w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-xs outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {profileError && (
              <p className="rounded-[5px] bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {profileError}
              </p>
            )}

            {profileNotice && (
              <p className="inline-flex items-center gap-1.5 rounded-[5px] bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                {profileNotice}
              </p>
            )}

            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-[5px] bg-[#E4002B] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
            >
              {savingProfile ? "Saving..." : "Save Branding, Location & Deals"}
            </button>

            {/* Danger Zone: Request Restaurant Deletion (Super Admin Approval Required) */}
            <div
              id="delete-restaurant-zone"
              className="mt-6 rounded-[5px] border border-rose-200 bg-rose-50/40 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-[#E4002B]">
                    <Trash2 className="h-4 w-4" />
                    <span>Delete Restaurant</span>
                  </h3>
                  <p className="mt-1 text-xs text-zinc-600">
                    Request permanent deletion of{" "}
                    <strong>{session.restaurantName}</strong> from Khaofox.
                    Deletion only happens after{" "}
                    <strong>Super Admin approves</strong> your request.
                  </p>
                </div>

                {deletionRequest?.status !== "pending" && !showDeleteForm && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteForm(true);
                      setDeleteError(null);
                      setDeleteNotice(null);
                    }}
                    className="shrink-0 rounded-[5px] border border-rose-300 bg-white px-3.5 py-2 text-xs font-bold text-[#E4002B] transition hover:bg-[#E4002B] hover:text-white"
                  >
                    Request Delete Restaurant
                  </button>
                )}
              </div>

              {deletionRequest?.status === "pending" && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-amber-200 bg-amber-50 p-3 text-xs">
                  <div>
                    <p className="font-bold text-amber-900">
                      Deletion Request Pending Super Admin Approval
                    </p>
                    <p className="mt-0.5 text-[11px] text-amber-800">
                      Submitted:{" "}
                      {new Date(deletionRequest.createdAt).toLocaleString(
                        "en-PK",
                        { timeZone: "Asia/Karachi" }
                      )}
                      {deletionRequest.reason
                        ? ` • Reason: ${deletionRequest.reason}`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={submittingDelete}
                    onClick={() => void handleCancelDeleteRequest()}
                    className="rounded-[5px] border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                  >
                    {submittingDelete ? "Cancelling..." : "Cancel Request"}
                  </button>
                </div>
              )}

              {deletionRequest?.status === "rejected" && !showDeleteForm && (
                <p className="mt-2.5 rounded-[5px] bg-white px-3 py-2 text-xs font-medium text-zinc-600">
                  Your previous deletion request was rejected by Super Admin.
                  You can submit a new request if needed.
                </p>
              )}

              {showDeleteForm && deletionRequest?.status !== "pending" && (
                <div className="mt-3 space-y-3 rounded-[5px] border border-rose-200 bg-white p-3.5">
                  <div>
                    <label
                      htmlFor="delete-reason"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      Reason for deleting restaurant (Optional)
                    </label>
                    <textarea
                      id="delete-reason"
                      rows={2}
                      maxLength={400}
                      value={deleteReason}
                      onChange={(e) => setDeleteReason(e.target.value)}
                      placeholder="e.g. Permanently closed branch, moving to new location..."
                      className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-xs outline-none focus:border-[#E4002B]"
                    />
                  </div>

                  <label className="flex cursor-pointer items-start gap-2 text-xs text-zinc-700">
                    <input
                      type="checkbox"
                      checked={deleteConfirmed}
                      onChange={(e) => setDeleteConfirmed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-[#E4002B] focus:ring-[#E4002B]"
                    />
                    <span>
                      I understand that once <strong>Super Admin approves</strong>{" "}
                      this request, my restaurant, menu items, and partner login
                      will be permanently deleted.
                    </span>
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={submittingDelete || !deleteConfirmed}
                      onClick={(e) => void handleSubmitDeleteRequest(e)}
                      className="rounded-[5px] bg-[#E4002B] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
                    >
                      {submittingDelete
                        ? "Sending Request..."
                        : "Send Delete Request to Admin"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeleteForm(false);
                        setDeleteConfirmed(false);
                        setDeleteError(null);
                      }}
                      className="rounded-[5px] border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {deleteError && (
                <p className="mt-2.5 rounded-[5px] bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-800">
                  {deleteError}
                </p>
              )}
              {deleteNotice && (
                <p className="mt-2.5 rounded-[5px] bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                  {deleteNotice}
                </p>
              )}
            </div>
          </form>
        )}

        {/* TAB 3A: ADD CATEGORY (DASHBOARD LAYOUT) */}
        {activeTab === "categories" && (
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              <div className="rounded-[5px] border border-zinc-200 bg-white p-2.5 sm:p-4">
                <p className="truncate text-[11px] font-medium text-zinc-500 sm:text-xs">
                  Total Categories
                </p>
                <p className="mt-1 text-xl font-extrabold text-zinc-900 sm:text-2xl">
                  {availableCategories.length}
                </p>
              </div>
              <div className="rounded-[5px] border border-rose-200 bg-white p-2.5 sm:p-4">
                <p className="truncate text-[11px] font-medium text-[#E4002B] sm:text-xs">
                  Custom
                </p>
                <p className="mt-1 text-xl font-extrabold text-[#E4002B] sm:text-2xl">
                  {customCategories.length}
                </p>
              </div>
              <div className="rounded-[5px] border border-emerald-200 bg-white p-2.5 sm:p-4">
                <p className="truncate text-[11px] font-medium text-emerald-700 sm:text-xs">
                  Menu Products
                </p>
                <p className="mt-1 text-xl font-extrabold text-emerald-600 sm:text-2xl">
                  {productItems.length}
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleAddCategory}
                className="h-fit space-y-4 rounded-[5px] border border-zinc-200 bg-white p-5 shadow-2xs lg:col-span-5"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[5px] bg-rose-50 text-[#E4002B]">
                    <FolderPlus className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-zinc-900">
                      Add New Category
                    </h2>
                    <p className="text-[11px] text-zinc-500">
                      Organize dishes into clear storefront sections
                    </p>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="new-category-name"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    Category Name
                  </label>
                  <input
                    id="new-category-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="e.g. Shawarma & Rolls"
                    className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                  />
                </div>

                {categoryError && (
                  <p className="rounded-[5px] bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    {categoryError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={addingCategory}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-[5px] bg-[#E4002B] py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>{addingCategory ? "Adding..." : "Save Category"}</span>
                </button>
              </form>

              <div className="space-y-4 lg:col-span-7">
                <div className="rounded-[5px] border border-zinc-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-zinc-900">
                      Your Custom Categories ({customCategories.length})
                    </h3>
                    <Link
                      href="/partner/products"
                      className="text-xs font-semibold text-[#E4002B] hover:underline"
                    >
                      + Add Product
                    </Link>
                  </div>
                  {customCategories.length === 0 ? (
                    <p className="mt-3 rounded-[5px] bg-zinc-50 p-4 text-center text-xs text-zinc-500">
                      No custom categories yet. Add one on the left!
                    </p>
                  ) : (
                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      {customCategories.map((cat) => {
                        const itemCount = menuItems.filter(
                          (m) => m.category.toLowerCase() === cat.name.toLowerCase()
                        ).length;
                        return (
                          <div
                            key={cat.id}
                            className="flex items-center justify-between rounded-[5px] border border-zinc-200 bg-zinc-50/50 px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-zinc-900">
                                {cat.name}
                              </p>
                              <p className="text-[11px] text-zinc-500">
                                {itemCount} {itemCount === 1 ? "item" : "items"}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCategory(cat.id)}
                              aria-label={`Delete ${cat.name}`}
                              className="rounded-[5px] border border-zinc-200 bg-white p-1.5 text-zinc-500 hover:border-rose-200 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="rounded-[5px] border border-zinc-200 bg-white p-5">
                  <h3 className="text-sm font-bold text-zinc-900">
                    Default Khaofox Categories
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {PRESET_CATEGORIES.map((cat) => {
                      const count = menuItems.filter(
                        (m) => m.category.toLowerCase() === cat.toLowerCase()
                      ).length;
                      return (
                        <span
                          key={cat}
                          className="inline-flex items-center gap-1.5 rounded-[5px] border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-semibold text-zinc-700"
                        >
                          <span>{cat}</span>
                          {count > 0 && (
                            <span className="rounded-full bg-rose-100 px-1.5 text-[10px] font-bold text-[#E4002B]">
                              {count}
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3B: ADD & MANAGE PRODUCTS (2-COLUMN NO-SCROLL ADD VIEW) */}
        {(activeTab === "products" || activeTab === "menu") && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-zinc-200 bg-white px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProductSubView("add")}
                  className={`inline-flex items-center gap-1.5 rounded-[5px] px-3.5 py-1.5 text-xs font-bold transition ${
                    productSubView === "add"
                      ? "bg-[#E4002B] text-white"
                      : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add New Product</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProductSubView("list")}
                  className={`inline-flex items-center gap-1.5 rounded-[5px] px-3.5 py-1.5 text-xs font-bold transition ${
                    productSubView === "list"
                      ? "bg-[#E4002B] text-white"
                      : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <UtensilsCrossed className="h-3.5 w-3.5" />
                  <span>Manage Existing ({productItems.length})</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs text-zinc-500">
                <span>
                  In Stock:{" "}
                  <strong className="text-emerald-600">
                    {productItems.filter((p) => p.isAvailable).length}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  Out of Stock:{" "}
                  <strong className="text-amber-600">
                    {productItems.filter((p) => !p.isAvailable).length}
                  </strong>
                </span>
              </div>
            </div>

            {productSubView === "add" ? (
              <form
                onSubmit={handleAddDish}
                className="grid gap-5 overflow-hidden rounded-[5px] border border-zinc-200 bg-white p-3.5 shadow-2xs sm:p-5 lg:grid-cols-12"
              >
                {/* Left Column: Basic Product Fields */}
                <div className="min-w-0 space-y-3.5 lg:col-span-6">
                  <div className="flex items-center gap-2 border-b border-zinc-100 pb-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-[5px] bg-rose-50 text-[#E4002B]">
                      <UtensilsCrossed className="h-4 w-4" />
                    </span>
                    <h2 className="text-sm font-bold text-zinc-900">
                      Product Details
                    </h2>
                  </div>

                  <div>
                    <label
                      htmlFor="dish-name"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      Dish Name
                    </label>
                    <input
                      id="dish-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={150}
                      value={dishName}
                      onChange={(e) => setDishName(e.target.value)}
                      placeholder="e.g. Chicken Zinger Burger"
                      className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="dish-category"
                        className="block text-xs font-semibold text-zinc-700"
                      >
                        Category
                      </label>
                      <select
                        id="dish-category"
                        value={dishCategory}
                        onChange={(e) => setDishCategory(e.target.value)}
                        className="mt-1 w-full rounded-[5px] border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                      >
                        {availableCategories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                        <option value="__custom__">+ Custom Category</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="dish-price"
                        className="block text-xs font-semibold text-zinc-700"
                      >
                        Price (Rs.)
                      </label>
                      <input
                        id="dish-price"
                        type="number"
                        min={0}
                        max={100000}
                        required
                        value={dishPrice}
                        onChange={(e) => setDishPrice(e.target.value)}
                        placeholder="450"
                        className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                      />
                    </div>
                  </div>

                  {dishCategory === "__custom__" && (
                    <div>
                      <label
                        htmlFor="custom-category"
                        className="block text-xs font-semibold text-zinc-700"
                      >
                        Custom Category Name
                      </label>
                      <input
                        id="custom-category"
                        type="text"
                        required
                        maxLength={60}
                        value={customCategory}
                        onChange={(e) => setCustomCategory(e.target.value)}
                        placeholder="e.g. Paratha Rolls"
                        className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="dish-desc"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      Description (Optional)
                    </label>
                    <textarea
                      id="dish-desc"
                      rows={2}
                      maxLength={300}
                      value={dishDescription}
                      onChange={(e) => setDishDescription(e.target.value)}
                      placeholder="Crispy chicken fillet with cheese & signature sauce"
                      className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-zinc-700">
                      Dish Photo (Optional)
                    </span>
                    <label className="mt-1 flex cursor-pointer items-center gap-3 rounded-[5px] border-2 border-dashed border-zinc-300 bg-zinc-50 p-2.5 transition hover:border-[#E4002B]">
                      {dishImageUrl ? (
                        <Image
                          src={dishImageUrl}
                          alt="Dish preview"
                          width={48}
                          height={48}
                          unoptimized
                          className="h-12 w-12 shrink-0 rounded-[5px] object-cover"
                        />
                      ) : (
                        <ImagePlus className="h-5 w-5 shrink-0 text-[#E4002B]" />
                      )}
                      <div className="min-w-0 flex-1 text-xs">
                        <p className="font-semibold text-zinc-800">
                          {dishImageUrl ? "Change dish photo" : "Upload dish photo"}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          Auto-compressed • PNG, JPG, WebP
                        </p>
                      </div>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setMenuError(null);
                          try {
                            const { dataUrl } = await readImageAsDataUrl(file, "menu");
                            setDishImageUrl(dataUrl);
                          } catch (err) {
                            setMenuError(
                              err instanceof Error ? err.message : "Invalid photo."
                            );
                          }
                        }}
                        className="sr-only"
                      />
                    </label>
                    {dishImageUrl && (
                      <button
                        type="button"
                        onClick={() => setDishImageUrl(null)}
                        className="mt-1 text-[11px] font-semibold text-zinc-500 hover:text-rose-600"
                      >
                        Remove photo
                      </button>
                    )}
                  </div>
                </div>

                {/* Right Column: Add-ons (Topping, Veggies, Base Sauce, Frequently Bought) + Submit */}
                <div className="flex min-w-0 flex-col justify-between space-y-3.5 lg:col-span-6">
                  <ProductVariantsEditor
                value={dishVariants}
                onChange={setDishVariants}
              />
              <AddonsBuilder value={dishAddons} onChange={setDishAddons} />

                  <div className="space-y-2.5">
                    {menuError && (
                      <p className="rounded-[5px] bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                        {menuError}
                      </p>
                    )}
                    {productNotice && (
                      <p className="inline-flex w-full items-center gap-1.5 rounded-[5px] bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{productNotice}</span>
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={addingDish}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-[5px] bg-[#E4002B] py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{addingDish ? "Adding..." : "Add Product"}</span>
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              /* Existing Products Management View */
              <div className="space-y-3">
              <div className="flex flex-wrap gap-2 rounded-[5px] border border-zinc-200 bg-white p-3">
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search products..."
                  className="min-w-0 flex-1 rounded-[5px] border border-zinc-200 px-3 py-1.5 text-xs outline-none focus:border-[#E4002B]"
                />
                <select
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="rounded-[5px] border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 outline-none focus:border-[#E4002B]"
                >
                  <option value="all">All Categories</option>
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {productItems.filter((item) => {
                const catOk =
                  productCategoryFilter === "all" ||
                  item.category === productCategoryFilter;
                const q = productSearch.trim().toLowerCase();
                const searchOk =
                  !q ||
                  item.name.toLowerCase().includes(q) ||
                  item.category.toLowerCase().includes(q);
                return catOk && searchOk;
              }).length === 0 ? (
                <div className="rounded-[5px] border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
                  No products match this filter. Add a product on the left!
                </div>
              ) : (
                productItems
                  .filter((item) => {
                    const catOk =
                      productCategoryFilter === "all" ||
                      item.category === productCategoryFilter;
                    const q = productSearch.trim().toLowerCase();
                    const searchOk =
                      !q ||
                      item.name.toLowerCase().includes(q) ||
                      item.category.toLowerCase().includes(q);
                    return catOk && searchOk;
                  })
                  .map((item) =>
                  editingItemId === item.id ? (
                    <form
                      key={item.id}
                      onSubmit={handleSaveEdit}
                      className="space-y-3 rounded-[5px] border-2 border-[#E4002B]/40 bg-white p-4 shadow-xs"
                    >
                      <div className="grid gap-3 sm:grid-cols-3">
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={150}
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Dish name"
                          className="rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B] sm:col-span-2"
                        />
                        <input
                          type="number"
                          required
                          min={0}
                          max={100000}
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          placeholder="Price (Rs.)"
                          className="rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={60}
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          placeholder="Category"
                          className="rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                        />
                        <label className="flex cursor-pointer items-center gap-2 rounded-[5px] border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:border-[#E4002B]">
                          <ImagePlus className="h-4 w-4 text-[#E4002B]" />
                          <span>
                            {editImageUrl ? "Change Photo" : "Upload Photo"}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const { dataUrl } = await readImageAsDataUrl(file, "menu");
                                setEditImageUrl(dataUrl);
                              } catch (err) {
                                setMenuError(
                                  err instanceof Error
                                    ? err.message
                                    : "Invalid photo."
                                );
                              }
                            }}
                            className="sr-only"
                          />
                        </label>
                      </div>

                      <input
                        type="text"
                        maxLength={300}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Description (optional)"
                        className="w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                      />

                      <ProductVariantsEditor
                        value={editVariants}
                        onChange={setEditVariants}
                      />
                      <AddonsBuilder value={editAddons} onChange={setEditAddons} />

                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={savingEdit}
                          className="rounded-[5px] bg-[#E4002B] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#C20024] disabled:opacity-50"
                        >
                          {savingEdit ? "Saving..." : "Save Changes"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingItemId(null)}
                          className="rounded-[5px] border border-zinc-200 px-4 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-zinc-200 bg-white p-4"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        {item.imageUrl && (
                          <Image
                            src={item.imageUrl}
                            alt={item.name}
                            width={56}
                            height={56}
                            unoptimized={item.imageUrl.startsWith("data:")}
                            className="h-14 w-14 shrink-0 rounded-[5px] object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-[#E4002B]">
                            {item.category}
                          </span>
                          <h3 className="truncate text-sm font-bold text-zinc-900 sm:text-base">
                            {item.name}
                          </h3>
                          {item.description && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500">
                              {item.description}
                            </p>
                          )}
                          <p className="mt-1 text-sm font-extrabold text-zinc-900">
                            Rs. {item.pricePkr.toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleAvailability(item)}
                          className={`rounded-[5px] px-2.5 py-1.5 text-xs font-bold transition ${
                            item.isAvailable
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                          }`}
                        >
                          {item.isAvailable ? "Available" : "Out of Stock"}
                        </button>

                        <button
                          type="button"
                          aria-label={`Edit ${item.name}`}
                          onClick={() => startEditDish(item)}
                          className="rounded-[5px] border border-zinc-200 p-2 text-zinc-600 transition hover:border-amber-300 hover:text-[#B45309]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => void handleDeleteDish(item.id)}
                          className="rounded-[5px] border border-zinc-200 p-2 text-zinc-500 transition hover:border-rose-200 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )
                )
              )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3C: ADD & MANAGE DEALS (2-COLUMN NO-SCROLL ADD VIEW) */}
        {activeTab === "deals" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-zinc-200 bg-white px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDealSubView("add")}
                  className={`inline-flex items-center gap-1.5 rounded-[5px] px-3.5 py-1.5 text-xs font-bold transition ${
                    dealSubView === "add"
                      ? "bg-[#E4002B] text-white"
                      : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add New Deal / Meal</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDealSubView("list")}
                  className={`inline-flex items-center gap-1.5 rounded-[5px] px-3.5 py-1.5 text-xs font-bold transition ${
                    dealSubView === "list"
                      ? "bg-[#E4002B] text-white"
                      : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Manage Existing ({dealItems.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDealSubView("offers")}
                  className={`inline-flex items-center gap-1.5 rounded-[5px] px-3.5 py-1.5 text-xs font-bold transition ${
                    dealSubView === "offers"
                      ? "bg-[#E4002B] text-white"
                      : "border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>Store Offers &amp; Flash Deals</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs text-zinc-500">
                <span>
                  Active:{" "}
                  <strong className="text-emerald-600">
                    {dealItems.filter((d) => d.isAvailable).length}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  Paused:{" "}
                  <strong className="text-amber-600">
                    {dealItems.filter((d) => !d.isAvailable).length}
                  </strong>
                </span>
              </div>
            </div>

            {dealSubView === "offers" ? (
              <form
                onSubmit={handleSaveStoreOffers}
                className="grid gap-5 rounded-[5px] border border-zinc-200 bg-white p-4 shadow-2xs sm:p-6 lg:grid-cols-2"
              >
                {/* Card 1: Order-Value Auto Discount */}
                <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
                  <div>
                    <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-emerald-700">
                      Automatic Cart Discount
                    </span>
                    <h3 className="mt-1.5 text-base font-extrabold text-zinc-900">
                      Order-Value % OFF Offer
                    </h3>
                    <p className="text-xs text-zinc-600">
                      Automatically gives customers a percentage discount when their order meets your minimum amount.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700">
                      Quick Select Discount (%)
                    </label>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {[0, 5, 10, 15, 20].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setAutoDiscountPercent(pct)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                            autoDiscountPercent === pct
                              ? "bg-emerald-600 text-white"
                              : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                          }`}
                        >
                          {pct === 0 ? "OFF (0%)" : `${pct}% OFF`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700">
                        Discount % (0–50)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={autoDiscountPercent}
                        onChange={(e) =>
                          setAutoDiscountPercent(
                            Math.max(0, Math.min(50, Number(e.target.value) || 0))
                          )
                        }
                        className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-bold outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700">
                        Minimum Order (Rs.)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={20000}
                        value={autoDiscountMinPkr}
                        onChange={(e) =>
                          setAutoDiscountMinPkr(
                            Math.max(0, Math.min(20000, Number(e.target.value) || 0))
                          )
                        }
                        className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-bold outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <p className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-zinc-700 border border-emerald-200">
                    {autoDiscountPercent > 0
                      ? `Live Preview: Customers get ${autoDiscountPercent}% OFF on orders Rs. ${autoDiscountMinPkr.toLocaleString()}+`
                      : "Auto-discount is currently OFF."}
                  </p>
                </div>

                {/* Card 2: Timed Dine-In / Flash Deal */}
                <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-amber-800">
                        Timed Khaofox Banner
                      </span>
                      <h3 className="mt-1.5 text-base font-extrabold text-zinc-900">
                        Dine-In Only / Flash Deal
                      </h3>
                      <p className="text-xs text-zinc-600">
                        Shows a featured banner on your shop page &amp; auto-expires after the selected days.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={dineInDealEnabled}
                      onClick={() => setDineInDealEnabled((prev) => !prev)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        dineInDealEnabled ? "bg-[#E4002B]" : "bg-zinc-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          dineInDealEnabled ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      Deal Headline
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={dineInDealTitle}
                      onChange={(e) => setDineInDealTitle(e.target.value)}
                      placeholder="e.g. Dine-In Only: All Large Pizzas Rs. 1,000"
                      className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#E4002B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      Auto-Expire Duration
                    </label>
                    <div className="mt-1.5 grid grid-cols-3 gap-2">
                      {([1, 3, 7] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            setDineInDealDays(d);
                            setDineInDealEnabled(true);
                          }}
                          className={`rounded-xl py-2 text-xs font-extrabold transition ${
                            dineInDealEnabled && dineInDealDays === d
                              ? "bg-[#E4002B] text-white"
                              : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                          }`}
                        >
                          {d} {d === 1 ? "Day" : "Days"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {dineInDealEnabled && dineInDealExpiresAt && (
                    <p className="text-[11px] font-semibold text-amber-800">
                      Active until:{" "}
                      {new Date(dineInDealExpiresAt).toLocaleString("en-PK", {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "Asia/Karachi",
                      })}
                    </p>
                  )}
                </div>

                <div className="lg:col-span-2 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4">
                  <div className="text-xs">
                    {offersError && (
                      <span className="font-bold text-rose-600">{offersError}</span>
                    )}
                    {offersNotice && (
                      <span className="font-bold text-emerald-700">{offersNotice}</span>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={savingOffers}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#E4002B] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#c80025] disabled:opacity-60"
                  >
                    {savingOffers ? "Saving..." : "Save Store Offers & Flash Deals"}
                  </button>
                </div>
              </form>
            ) : dealSubView === "add" ? (
              <form
                onSubmit={handleAddDeal}
                className="grid gap-5 overflow-hidden rounded-[5px] border border-zinc-200 bg-white p-3.5 shadow-2xs sm:p-5 lg:grid-cols-12"
              >
                {/* Left Column: Deal / Meal Details */}
                <div className="min-w-0 space-y-3.5 lg:col-span-6">
                  <div className="flex items-center gap-2 border-b border-zinc-100 pb-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-[5px] bg-rose-50 text-[#E4002B]">
                      <Layers className="h-4 w-4" />
                    </span>
                    <h2 className="text-sm font-bold text-zinc-900">
                      Deal / Meal Details
                    </h2>
                  </div>

                  <div>
                    <label
                      htmlFor="deal-name"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      Deal or Meal Title
                    </label>
                    <input
                      id="deal-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={150}
                      value={dealName}
                      onChange={(e) => setDealName(e.target.value)}
                      placeholder="e.g. Family Zinger Deal (4 Burgers + 1.5L Drink)"
                      className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="deal-category"
                        className="block text-xs font-semibold text-zinc-700"
                      >
                        Deal Category
                      </label>
                      <input
                        id="deal-category"
                        type="text"
                        required
                        maxLength={60}
                        value={dealCategory}
                        onChange={(e) => setDealCategory(e.target.value)}
                        placeholder="Deals"
                        className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="deal-price"
                        className="block text-xs font-semibold text-zinc-700"
                      >
                        Deal Price (Rs.)
                      </label>
                      <input
                        id="deal-price"
                        type="number"
                        min={0}
                        max={100000}
                        required
                        value={dealPrice}
                        onChange={(e) => setDealPrice(e.target.value)}
                        placeholder="1450"
                        className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="deal-original-price"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      Original Price Before Discount (Optional — shows crossed-out price &amp; % OFF badge)
                    </label>
                    <input
                      id="deal-original-price"
                      type="number"
                      min={0}
                      max={200000}
                      value={dealOriginalPrice}
                      onChange={(e) => setDealOriginalPrice(e.target.value)}
                      placeholder="e.g. 1600 (if Deal Price is 1450)"
                      className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="deal-desc"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      What&apos;s Included in Deal / Meal
                    </label>
                    <textarea
                      id="deal-desc"
                      rows={2}
                      maxLength={300}
                      value={dealDescription}
                      onChange={(e) => setDealDescription(e.target.value)}
                      placeholder="2 Zinger Burgers, Large Fries, 2 Garlic Mayo & 1.5L Drink"
                      className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-zinc-700">
                      Deal Photo (Optional)
                    </span>
                    <label className="mt-1 flex cursor-pointer items-center gap-3 rounded-[5px] border-2 border-dashed border-zinc-300 bg-zinc-50 p-2.5 transition hover:border-[#E4002B]">
                      {dealImageUrl ? (
                        <Image
                          src={dealImageUrl}
                          alt="Deal preview"
                          width={48}
                          height={48}
                          unoptimized
                          className="h-12 w-12 shrink-0 rounded-[5px] object-cover"
                        />
                      ) : (
                        <ImagePlus className="h-5 w-5 shrink-0 text-[#E4002B]" />
                      )}
                      <div className="min-w-0 flex-1 text-xs">
                        <p className="font-semibold text-zinc-800">
                          {dealImageUrl ? "Change deal photo" : "Upload deal photo"}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          Auto-compressed • PNG, JPG, WebP
                        </p>
                      </div>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setDealError(null);
                          try {
                            const { dataUrl } = await readImageAsDataUrl(file, "menu");
                            setDealImageUrl(dataUrl);
                          } catch (err) {
                            setDealError(
                              err instanceof Error ? err.message : "Invalid photo."
                            );
                          }
                        }}
                        className="sr-only"
                      />
                    </label>
                    {dealImageUrl && (
                      <button
                        type="button"
                        onClick={() => setDealImageUrl(null)}
                        className="mt-1 text-[11px] font-semibold text-zinc-500 hover:text-rose-600"
                      >
                        Remove photo
                      </button>
                    )}
                  </div>
                </div>

                {/* Right Column: Add-ons + Publish Deal */}
                <div className="flex min-w-0 flex-col justify-between space-y-3.5 lg:col-span-6">
                  <ProductVariantsEditor
                value={dealVariants}
                onChange={setDealVariants}
              />
              <AddonsBuilder value={dealAddons} onChange={setDealAddons} />

                  <div className="space-y-2.5">
                    {dealError && (
                      <p className="rounded-[5px] bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                        {dealError}
                      </p>
                    )}
                    {dealNotice && (
                      <p className="inline-flex w-full items-center gap-1.5 rounded-[5px] bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{dealNotice}</span>
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={addingDeal}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-[5px] bg-[#E4002B] py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{addingDeal ? "Creating..." : "Publish Deal"}</span>
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                {dealItems.length === 0 ? (
                  <div className="rounded-[5px] border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
                    No deals yet. Create your first combo deal!
                  </div>
                ) : (
                  dealItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-amber-200 bg-white p-4"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        {item.imageUrl && (
                          <Image
                            src={item.imageUrl}
                            alt={item.name}
                            width={56}
                            height={56}
                            unoptimized={item.imageUrl.startsWith("data:")}
                            className="h-14 w-14 shrink-0 rounded-[5px] object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                            Deal • {item.category}
                          </span>
                          <h3 className="mt-1 truncate text-sm font-bold text-zinc-900 sm:text-base">
                            {item.name}
                          </h3>
                          {item.description && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500">
                              {item.description}
                            </p>
                          )}
                          <p className="mt-1 text-sm font-extrabold text-zinc-900">
                            Rs. {item.pricePkr.toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleAvailability(item)}
                          className={`rounded-[5px] px-2.5 py-1.5 text-xs font-bold transition ${
                            item.isAvailable
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                          }`}
                        >
                          {item.isAvailable ? "Active" : "Paused"}
                        </button>

                        <button
                          type="button"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => void handleDeleteDish(item.id)}
                          className="rounded-[5px] border border-zinc-200 p-2 text-zinc-500 transition hover:border-rose-200 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3E: ALL PRODUCTS & DEALS (ONLY VIEW/MANAGE PAGE) */}
        {activeTab === "catalog" && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-[5px] border border-zinc-200 bg-white p-4">
                <p className="text-xs font-medium text-zinc-500">Total Items</p>
                <p className="mt-1 text-2xl font-extrabold text-zinc-900">
                  {menuItems.length}
                </p>
              </div>
              <div className="rounded-[5px] border border-zinc-200 bg-white p-4">
                <p className="text-xs font-medium text-zinc-500">Products</p>
                <p className="mt-1 text-2xl font-extrabold text-zinc-900">
                  {productItems.length}
                </p>
              </div>
              <div className="rounded-[5px] border border-amber-200 bg-white p-4">
                <p className="text-xs font-medium text-amber-700">Deals</p>
                <p className="mt-1 text-2xl font-extrabold text-amber-600">
                  {dealItems.length}
                </p>
              </div>
              <div className="rounded-[5px] border border-emerald-200 bg-white p-4">
                <p className="text-xs font-medium text-emerald-700">In Stock</p>
                <p className="mt-1 text-2xl font-extrabold text-emerald-600">
                  {menuItems.filter((m) => m.isAvailable).length}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 rounded-[5px] border border-zinc-200 bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "all", label: `All (${menuItems.length})` },
                      { id: "products", label: `Products (${productItems.length})` },
                      { id: "deals", label: `Deals (${dealItems.length})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCatalogTypeFilter(t.id)}
                      className={`rounded-[5px] px-3 py-1.5 text-xs font-bold transition ${
                        catalogTypeFilter === t.id
                          ? "bg-[#E4002B] text-white"
                          : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                  <span className="mx-1 hidden text-zinc-300 sm:inline">|</span>
                  {(
                    [
                      { id: "all", label: "All Status" },
                      { id: "active", label: "Active" },
                      { id: "inactive", label: "Inactive" },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setCatalogStatusFilter(st.id)}
                      className={`rounded-[5px] px-2.5 py-1.5 text-xs font-semibold transition ${
                        catalogStatusFilter === st.id
                          ? "bg-zinc-900 text-white"
                          : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href="/partner/products"
                    className="rounded-[5px] bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-zinc-800"
                  >
                    + Product
                  </Link>
                  <Link
                    href="/partner/deals"
                    className="rounded-[5px] bg-[#E4002B] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#C20024]"
                  >
                    + Deal
                  </Link>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search products or deals..."
                  className="min-w-0 flex-1 rounded-[5px] border border-zinc-200 px-3 py-2 text-xs outline-none focus:border-[#E4002B]"
                />
                <select
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="rounded-[5px] border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 outline-none focus:border-[#E4002B] sm:w-48"
                >
                  <option value="all">All Categories</option>
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {menuItems
                .filter((item) => {
                  if (catalogTypeFilter === "products" && item.isDeal) return false;
                  if (catalogTypeFilter === "deals" && !item.isDeal) return false;
                  if (catalogStatusFilter === "active" && !item.isAvailable) return false;
                  if (catalogStatusFilter === "inactive" && item.isAvailable) return false;
                  if (
                    productCategoryFilter !== "all" &&
                    item.category !== productCategoryFilter
                  ) {
                    return false;
                  }
                  const q = productSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    item.name.toLowerCase().includes(q) ||
                    item.category.toLowerCase().includes(q)
                  );
                })
                .map((item) =>
                  editingItemId === item.id ? (
                    <form
                      key={`edit-${item.id}`}
                      onSubmit={handleSaveEdit}
                      className="space-y-3 rounded-[5px] border-2 border-[#E4002B]/50 bg-white p-4 shadow-xs sm:col-span-2 lg:col-span-3"
                    >
                      <div className="grid gap-3 sm:grid-cols-3">
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={150}
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Name"
                          className="rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B] sm:col-span-2"
                        />
                        <input
                          type="number"
                          required
                          min={0}
                          max={100000}
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          placeholder="Price (Rs.)"
                          className="rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                        />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          maxLength={60}
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          placeholder="Category"
                          className="rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                        />
                        <input
                          type="text"
                          maxLength={300}
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          placeholder="Description (optional)"
                          className="rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                        />
                      </div>
                      <ProductVariantsEditor
                        value={editVariants}
                        onChange={setEditVariants}
                      />
                      <AddonsBuilder value={editAddons} onChange={setEditAddons} />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={savingEdit}
                          className="rounded-[5px] bg-[#E4002B] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#C20024] disabled:opacity-50"
                        >
                          {savingEdit ? "Saving..." : "Save Changes"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingItemId(null)}
                          className="rounded-[5px] border border-zinc-200 px-4 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <article
                      key={`cat-${item.id}`}
                      className={`flex flex-col justify-between rounded-[5px] border bg-white p-4 shadow-2xs ${
                        item.isDeal ? "border-amber-200" : "border-zinc-200"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wide text-[#E4002B]">
                              {item.category}
                            </span>
                            {item.isDeal && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                Deal
                              </span>
                            )}
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              item.isAvailable
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-zinc-200 text-zinc-600"
                            }`}
                          >
                            {item.isAvailable ? "Active" : "Inactive"}
                          </span>
                        </div>

                        <div className="mt-3 flex items-center gap-3">
                          {item.imageUrl ? (
                            <Image
                              src={item.imageUrl}
                              alt={item.name}
                              width={64}
                              height={64}
                              unoptimized={item.imageUrl.startsWith("data:")}
                              className="h-16 w-16 shrink-0 rounded-[5px] object-cover"
                            />
                          ) : (
                            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[5px] bg-zinc-100 text-zinc-400">
                              <UtensilsCrossed className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <h3 className="truncate text-sm font-bold text-zinc-900">
                              {item.name}
                            </h3>
                            <p className="mt-0.5 text-base font-extrabold text-[#E4002B]">
                              Rs. {item.pricePkr.toLocaleString()}
                            </p>
                          </div>
                        </div>

                        {item.description && (
                          <p className="mt-2.5 line-clamp-2 text-xs text-zinc-500">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex items-center gap-1.5 border-t border-zinc-100 pt-3">
                        <button
                          type="button"
                          onClick={() => void handleToggleAvailability(item)}
                          className={`flex-1 rounded-[5px] px-2.5 py-1.5 text-xs font-bold transition ${
                            item.isAvailable
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                          }`}
                        >
                          {item.isAvailable ? "Active" : "Inactive"}
                        </button>

                        <button
                          type="button"
                          aria-label={`Edit ${item.name}`}
                          onClick={() => startEditDish(item)}
                          className="rounded-[5px] border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:border-amber-300 hover:text-[#B45309]"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => void handleDeleteDish(item.id)}
                          className="rounded-[5px] border border-zinc-200 p-1.5 text-zinc-500 transition hover:border-rose-200 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </article>
                  )
                )}
            </div>
          </div>
        )}

        {/* TAB 3D: ADD & MANAGE COUPONS (DEDICATED PAGE) */}
        {activeTab === "coupons" && (
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              <div className="rounded-[5px] border border-zinc-200 bg-white p-2.5 sm:p-4">
                <p className="truncate text-[11px] font-medium text-zinc-500 sm:text-xs">
                  Total Coupons
                </p>
                <p className="mt-1 text-xl font-extrabold text-zinc-900 sm:text-2xl">
                  {coupons.length}
                </p>
              </div>
              <div className="rounded-[5px] border border-emerald-200 bg-white p-2.5 sm:p-4">
                <p className="truncate text-[11px] font-medium text-emerald-700 sm:text-xs">
                  Active
                </p>
                <p className="mt-1 text-xl font-extrabold text-emerald-600 sm:text-2xl">
                  {coupons.filter((c) => c.isActive).length}
                </p>
              </div>
              <div className="rounded-[5px] border border-amber-200 bg-white p-2.5 sm:p-4">
                <p className="truncate text-[11px] font-medium text-amber-700 sm:text-xs">
                  Paused
                </p>
                <p className="mt-1 text-xl font-extrabold text-amber-600 sm:text-2xl">
                  {coupons.filter((c) => !c.isActive).length}
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleAddCoupon}
                className="h-fit space-y-4 rounded-[5px] border border-zinc-200 bg-white p-5 shadow-2xs lg:col-span-5"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[5px] bg-rose-50 text-[#E4002B]">
                    <Tag className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-zinc-900">
                      Create Promo / Coupon Code
                    </h2>
                    <p className="text-[11px] text-zinc-500">
                      Customers apply this at checkout for instant discount
                    </p>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="coupon-code"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    Coupon Code
                  </label>
                  <input
                    id="coupon-code"
                    type="text"
                    required
                    minLength={3}
                    maxLength={32}
                    value={couponCode}
                    onChange={(e) =>
                      setCouponCode(e.target.value.toUpperCase())
                    }
                    placeholder="e.g. SOHAWA10"
                    className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm font-bold uppercase outline-none focus:border-[#E4002B]"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="coupon-type"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      Type
                    </label>
                    <select
                      id="coupon-type"
                      value={couponType}
                      onChange={(e) =>
                        setCouponType(
                          e.target.value === "percent" ? "percent" : "flat"
                        )
                      }
                      className="mt-1 w-full rounded-[5px] border border-zinc-200 bg-white px-2.5 py-2 text-sm outline-none focus:border-[#E4002B]"
                    >
                      <option value="flat">Flat (Rs.)</option>
                      <option value="percent">Percent (%)</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="coupon-value"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      {couponType === "percent" ? "Discount %" : "Off (Rs.)"}
                    </label>
                    <input
                      id="coupon-value"
                      type="number"
                      required
                      min={1}
                      max={couponType === "percent" ? 80 : 10000}
                      value={couponValue}
                      onChange={(e) => setCouponValue(e.target.value)}
                      placeholder={couponType === "percent" ? "10" : "100"}
                      className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="coupon-min"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      Min Order (Rs.)
                    </label>
                    <input
                      id="coupon-min"
                      type="number"
                      min={0}
                      max={50000}
                      value={couponMinOrder}
                      onChange={(e) => setCouponMinOrder(e.target.value)}
                      placeholder="500"
                      className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                    />
                  </div>
                </div>

                {couponError && (
                  <p className="rounded-[5px] bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    {couponError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={addingCoupon}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-[5px] bg-[#E4002B] py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>{addingCoupon ? "Saving..." : "Publish Coupon"}</span>
                </button>
              </form>

              <div className="space-y-3 lg:col-span-7">
                {coupons.length === 0 ? (
                  <div className="rounded-[5px] border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
                    No promo codes yet. Create your first coupon on the left!
                  </div>
                ) : (
                  coupons.map((cp) => (
                    <div
                      key={cp.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-zinc-200 bg-white p-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-[5px] bg-rose-50 px-2.5 py-1 text-xs font-extrabold tracking-wide text-[#E4002B]">
                            {cp.code}
                          </span>
                          <span className="text-sm font-bold text-zinc-900">
                            {cp.discountType === "percent"
                              ? `${cp.discountValue}% OFF`
                              : `Rs. ${cp.discountValue} OFF`}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-500">
                          {cp.minOrderPkr > 0
                            ? `Min order Rs. ${cp.minOrderPkr.toLocaleString()}`
                            : "No minimum order"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleCoupon(cp)}
                          className={`rounded-[5px] px-2.5 py-1.5 text-xs font-bold ${
                            cp.isActive
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-zinc-100 text-zinc-600"
                          }`}
                        >
                          {cp.isActive ? "Active" : "Paused"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCoupon(cp.id)}
                          aria-label={`Delete ${cp.code}`}
                          className="rounded-[5px] border border-zinc-200 p-2 text-zinc-500 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: MONTHLY SUBSCRIPTION */}
        {activeTab === "subscription" && (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="rounded-[5px] border border-emerald-200 bg-white p-6 shadow-2xs">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Launch Offer Active — FREE
                  </span>
                  <h2 className="mt-3 text-xl font-extrabold text-zinc-900">
                    Khaofox Monthly Partner Plan
                  </h2>
                  <p className="mt-1 text-sm text-zinc-600">
                    First 6–8 months are completely free for Khaofox partner
                    restaurants. After the free launch period, the standard plan
                    is only <strong>Rs. 1,500 / month</strong>.
                  </p>
                </div>

                <div className="rounded-[5px] bg-rose-50 px-5 py-3 text-right">
                  <p className="text-xs font-semibold text-zinc-600">
                    Standard Plan
                  </p>
                  <p className="text-2xl font-extrabold text-[#E4002B]">
                    Rs. 1,500
                    <span className="text-xs font-semibold text-zinc-500">
                      /mo
                    </span>
                  </p>
                </div>
              </div>

              <ul className="mt-5 grid gap-2 text-xs font-medium text-zinc-700 sm:grid-cols-2">
                <li className="flex items-center gap-2 rounded-[5px] bg-zinc-50 p-3">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Unlimited Cash on Delivery orders</span>
                </li>
                <li className="flex items-center gap-2 rounded-[5px] bg-zinc-50 p-3">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Full Logo, Banner &amp; Menu management</span>
                </li>
                <li className="flex items-center gap-2 rounded-[5px] bg-zinc-50 p-3">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>0% commission during free launch period</span>
                </li>
                <li className="flex items-center gap-2 rounded-[5px] bg-zinc-50 p-3">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Direct self-delivery &amp; instant cash</span>
                </li>
              </ul>
            </div>

            {/* Renewal / Payment Submission */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSubError(null);
                setSubSubmitting(true);
                try {
                  const res = await fetch("/api/partner/subscription", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ transactionId: subTxId }),
                  });
                  const data = (await res.json()) as {
                    request?: SubscriptionRequestItem;
                    error?: string;
                  };
                  if (!res.ok || !data.request) {
                    setSubError(data.error ?? "Could not submit request.");
                    return;
                  }
                  setSubRequests((prev) => [
                    data.request as SubscriptionRequestItem,
                    ...prev,
                  ]);
                  setSubTxId("");
                } catch {
                  setSubError("Network error. Please try again.");
                } finally {
                  setSubSubmitting(false);
                }
              }}
              className="rounded-[5px] border border-zinc-200 bg-white p-6 shadow-2xs"
            >
              <h3 className="text-base font-bold text-zinc-900">
                Submit Monthly Renewal (Rs. 1,500)
              </h3>
              <p className="mt-1 text-xs text-zinc-500">
                When your free launch period ends, send Rs. 1,500 via
                Easypaisa/JazzCash and enter the Transaction ID below.
              </p>

              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={80}
                  value={subTxId}
                  onChange={(e) => setSubTxId(e.target.value)}
                  placeholder="Enter Easypaisa / JazzCash Transaction ID"
                  className="flex-1 rounded-[5px] border border-zinc-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#E4002B]"
                />
                <button
                  type="submit"
                  disabled={subSubmitting}
                  className="shrink-0 rounded-[5px] bg-[#E4002B] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
                >
                  {subSubmitting ? "Submitting..." : "Verify Payment"}
                </button>
              </div>

              {subError && (
                <p className="mt-3 rounded-[5px] bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {subError}
                </p>
              )}

              {subRequests.length > 0 && (
                <div className="mt-5 border-t border-zinc-100 pt-4">
                  <p className="text-xs font-bold text-zinc-700">
                    Submitted Requests
                  </p>
                  <ul className="mt-2 space-y-2">
                    {subRequests.map((req) => (
                      <li
                        key={req.id}
                        className="flex items-center justify-between rounded-[5px] bg-zinc-50 px-3 py-2 text-xs"
                      >
                        <span>
                          <strong className="font-mono">
                            {req.transactionId}
                          </strong>{" "}
                          • Rs. {req.amountPkr.toLocaleString()}
                        </span>
                        <span className="rounded-[5px] bg-amber-100 px-2.5 py-0.5 font-bold uppercase text-amber-800">
                          {req.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </form>
          </div>
        )}

        {/* TAB 5: PROMOTIONS & SPONSOR ADS */}
        {activeTab === "promotions" && (
          <div className="mx-auto max-w-4xl space-y-6">
            <div className="rounded-[5px] border border-rose-200 bg-gradient-to-r from-[#FFF5F8] via-white to-[#FFF0F5] p-6">
              <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-rose-100 px-3 py-1 text-xs font-bold text-[#E4002B]">
                <Sparkles className="h-3.5 w-3.5" />
                Location-Based Sponsor Ads
              </span>
              <h2 className="mt-3 text-xl font-extrabold text-zinc-900">
                Appear at the TOP in your City
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Your restaurant is pinned at the top of{" "}
                <strong>Popular Restaurants</strong> &amp;{" "}
                <strong>All Restaurants</strong> only for customers in your own
                city on Khaofox. Automatically turns off after the duration
                ends.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setPromoPackage("6days")}
                className={`rounded-[5px] border p-5 text-left transition ${
                  promoPackage === "6days"
                    ? "border-[#E4002B] bg-white ring-2 ring-[#E4002B]/20"
                    : "border-zinc-200 bg-white hover:border-zinc-300"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-[5px] bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-[#E4002B]">
                    Most Popular
                  </span>
                  <span className="text-xs font-semibold text-zinc-500">
                    6 Days
                  </span>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-zinc-900">
                  Rs. 2,000
                </p>
                <p className="mt-1 text-xs text-zinc-600">
                  Top Sponsored spot in your city for 6 days. Auto-expires after
                  6 days.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setPromoPackage("3days")}
                className={`rounded-[5px] border p-5 text-left transition ${
                  promoPackage === "3days"
                    ? "border-[#E4002B] bg-white ring-2 ring-[#E4002B]/20"
                    : "border-zinc-200 bg-white hover:border-zinc-300"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-[5px] bg-zinc-100 px-2.5 py-0.5 text-xs font-bold text-zinc-700">
                    Starter Boost
                  </span>
                  <span className="text-xs font-semibold text-zinc-500">
                    3 Days
                  </span>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-zinc-900">
                  Rs. 1,000
                </p>
                <p className="mt-1 text-xs text-zinc-600">
                  Weekend or special-deal boost for 3 days in your local area.
                </p>
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPromoError(null);
                setPromoSubmitting(true);
                try {
                  const res = await fetch("/api/partner/promotions", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      packageKey: promoPackage,
                      transactionId: promoTxId,
                    }),
                  });
                  const data = (await res.json()) as {
                    request?: PromotionRequestItem;
                    error?: string;
                  };
                  if (!res.ok || !data.request) {
                    setPromoError(data.error ?? "Could not submit request.");
                    return;
                  }
                  setPromoRequests((prev) => [
                    data.request as PromotionRequestItem,
                    ...prev,
                  ]);
                  setPromoTxId("");
                } catch {
                  setPromoError("Network error. Please try again.");
                } finally {
                  setPromoSubmitting(false);
                }
              }}
              className="rounded-[5px] border border-zinc-200 bg-white p-6 shadow-2xs"
            >
              <h3 className="text-base font-bold text-zinc-900">
                Activate Sponsor Ad (
                {promoPackage === "6days"
                  ? "Rs. 2,000 / 6 Days"
                  : "Rs. 1,000 / 3 Days"}
                )
              </h3>
              <p className="mt-1 text-xs text-zinc-500">
                Enter your Easypaisa / JazzCash Transaction ID to request your
                Top Sponsored placement.
              </p>

              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={80}
                  value={promoTxId}
                  onChange={(e) => setPromoTxId(e.target.value)}
                  placeholder="Enter Easypaisa / JazzCash Transaction ID"
                  className="flex-1 rounded-[5px] border border-zinc-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#E4002B]"
                />
                <button
                  type="submit"
                  disabled={promoSubmitting}
                  className="shrink-0 rounded-[5px] bg-[#E4002B] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
                >
                  {promoSubmitting ? "Submitting..." : "Request Sponsor Ad"}
                </button>
              </div>

              {promoError && (
                <p className="mt-3 rounded-[5px] bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {promoError}
                </p>
              )}

              {promoRequests.length > 0 && (
                <div className="mt-5 border-t border-zinc-100 pt-4">
                  <p className="text-xs font-bold text-zinc-700">
                    Sponsor Ad History
                  </p>
                  <ul className="mt-2 space-y-2">
                    {promoRequests.map((req) => (
                      <li
                        key={req.id}
                        className="flex items-center justify-between rounded-[5px] bg-zinc-50 px-3 py-2 text-xs"
                      >
                        <span>
                          <strong className="font-mono">
                            {req.transactionId}
                          </strong>{" "}
                          • {req.days} Days (Rs.{" "}
                          {req.amountPkr.toLocaleString()})
                        </span>
                        <span className="rounded-[5px] bg-amber-100 px-2.5 py-0.5 font-bold uppercase text-amber-800">
                          {req.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </form>
          </div>
        )}
      </main>
      </div>

      {/* Payment Proof Lightbox Modal */}
      {proofModalOrder && proofModalOrder.paymentProofUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
          onClick={() => setProofModalOrder(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
              <div>
                <h3 className="text-sm font-extrabold text-zinc-900">
                  Payment Proof — {proofModalOrder.orderCode}
                </h3>
                <p className="text-[11px] text-zinc-500">
                  {proofModalOrder.paymentMethod === "easypaisa"
                    ? "EasyPaisa"
                    : "JazzCash"}{" "}
                  • Rs. {proofModalOrder.totalPkr.toLocaleString()}
                  {proofModalOrder.paymentTid
                    ? ` • TID: ${proofModalOrder.paymentTid}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofModalOrder(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-y-auto bg-zinc-950 p-3 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={proofModalOrder.paymentProofUrl}
                alt={`Payment proof for ${proofModalOrder.orderCode}`}
                className="mx-auto max-h-[68vh] w-auto rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Cancel Order Reason Modal */}
      {cancelModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleConfirmCancelOrder}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-zinc-900">
                  Cancel Order {cancelModalOrder.orderCode}?
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Select or write a reason — the customer will see it on Track Order &amp; WhatsApp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelModalOrder(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {PRESET_CANCEL_REASONS.map((preset) => {
                const active = cancelReason === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCancelReason(preset)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? "border-[#E4002B] bg-rose-50 text-[#E4002B]"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-rose-200"
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>

            <div className="mt-3">
              <label
                htmlFor="partner-cancel-reason"
                className="block text-xs font-bold text-zinc-700"
              >
                Reason for Customer
              </label>
              <textarea
                id="partner-cancel-reason"
                rows={2}
                maxLength={200}
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Chicken Biryani is finished right now..."
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
              />
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModalOrder(null)}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
              >
                Keep Order
              </button>
              <button
                type="submit"
                disabled={submittingCancel || !cancelReason.trim()}
                className="rounded-xl bg-[#E4002B] px-4 py-2 text-xs font-bold text-white hover:bg-[#C20024] disabled:opacity-50"
              >
                {submittingCancel ? "Cancelling..." : "Confirm Cancel"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mandatory Post-Account Tax Responsibility Declaration Modal */}
      {initProfile && !taxDeclaration.accepted && (
        <PartnerTaxAgreementModal
          restaurantName={taxDeclaration.restaurantName || session.restaurantName}
          areaName={taxDeclaration.areaName || "Pakistan"}
          phone={taxDeclaration.phone || initProfile.phone || ""}
          email={partnerEmail}
          onAccepted={(record) => setTaxDeclaration(record)}
        />
      )}

      {/* Mobile Bottom Navigation Bar for Partner Kitchens */}
      <nav
        aria-label="Partner quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-zinc-200 bg-white/95 px-1 py-1.5 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur-md lg:hidden"
      >
        <button
          type="button"
          onClick={() => navigateTab("orders", "/partner")}
          className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[5px] py-1 text-[10px] font-bold transition ${
            activeTab === "orders"
              ? "text-[#E4002B]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          <span>Orders</span>
          {pendingCount > 0 && (
            <span className="absolute top-0.5 right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E4002B] px-1 text-[9px] font-extrabold text-white">
              {pendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => navigateTab("catalog", "/partner/catalog")}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-[5px] py-1 text-[10px] font-bold transition ${
            activeTab === "catalog" ||
            activeTab === "products" ||
            activeTab === "deals"
              ? "text-[#E4002B]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <UtensilsCrossed className="h-4 w-4" />
          <span>Menu</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTab("reviews", "/partner/reviews")}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-[5px] py-1 text-[10px] font-bold transition ${
            activeTab === "reviews"
              ? "text-[#E4002B]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <MessageSquareReply className="h-4 w-4" />
          <span>Reviews</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("branding");
            setSidebarOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-[5px] py-1 text-[10px] font-bold transition ${
            activeTab === "branding"
              ? "text-[#E4002B]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>Store</span>
        </button>

        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 rounded-[5px] py-1 text-[10px] font-bold text-zinc-500 transition hover:text-zinc-900"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
