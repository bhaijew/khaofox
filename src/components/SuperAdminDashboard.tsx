"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  Ban,
  Bell,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Eye,
  FileCheck2,
  Gift,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  Phone,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import type { AdminOrderRecord } from "@/app/api/admin/orders/route";
import type {
  AdminDeletionRequest,
  AdminLiveVisitors,
  AdminPromotionRequest,
  AdminRestaurant,
  AdminSubscriptionRequest,
  AdminUser,
} from "@/app/api/admin/overview/route";
import type { AdminSession } from "@/lib/admin-auth";
import { AdminBannersManager } from "@/components/AdminBannersManager";
import { AdminUserActivityModal } from "@/components/AdminUserActivityModal";
import {
  TaxComplianceReportModal,
  type TaxDeclarationSummary,
} from "@/components/PartnerTaxDeclaration";

interface SuperAdminDashboardProps {
  session: AdminSession;
}

function playAdminAlertChime() {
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
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };
    playTone(784, now, 0.16);
    playTone(1046.5, now + 0.15, 0.25);
  } catch {
    // Ignore autoplay restrictions
  }
}

export function SuperAdminDashboard({ session }: SuperAdminDashboardProps) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<
    | "verification"
    | "restaurants"
    | "orders"
    | "users"
    | "banners"
    | "subscriptions"
    | "promotions"
    | "deletions"
    | "settings"
  >("verification");
  const [orders, setOrders] = useState<AdminOrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersQuery, setOrdersQuery] = useState("");
  const [ordersStatusFilter, setOrdersStatusFilter] = useState("all");
  const [ordersShopFilter, setOrdersShopFilter] = useState("all");
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [referralEnabled, setReferralEnabled] = useState<boolean>(true);
  const [engagementEngineEnabled, setEngagementEngineEnabled] =
    useState<boolean>(true);
  const [engagementWhatsappEnabled, setEngagementWhatsappEnabled] =
    useState<boolean>(true);
  const [engagementStats, setEngagementStats] = useState<{
    sentLast24h: number;
    pushSubscribers: number;
    noOrderCustomers: number;
    totalCustomers: number;
    vapidConfigured: boolean;
    openAreas: Array<{ slug: string; areaName: string; openCount: number }>;
  } | null>(null);
  const [runningEngine, setRunningEngine] = useState(false);
  const [engineRunMessage, setEngineRunMessage] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [taxReportModal, setTaxReportModal] =
    useState<TaxDeclarationSummary | null>(null);
  const [selectedActivityUser, setSelectedActivityUser] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "active" | "sponsored"
  >("all");
  const [userFilter, setUserFilter] = useState<"all" | "online" | "blocked">(
    "all"
  );
  const [userSearch, setUserSearch] = useState("");
  const [restaurants, setRestaurants] = useState<AdminRestaurant[]>([]);
  const [subscriptions, setSubscriptions] = useState<AdminSubscriptionRequest[]>(
    []
  );
  const [promotions, setPromotions] = useState<AdminPromotionRequest[]>([]);
  const [deletionRequests, setDeletionRequests] = useState<
    AdminDeletionRequest[]
  >([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [liveVisitors, setLiveVisitors] = useState<AdminLiveVisitors>({
    totalOnline: 0,
    loggedInOnline: 0,
    guestOnline: 0,
    activePages: [],
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [newRestaurantToast, setNewRestaurantToast] = useState(false);
  const knownRestaurantIdsRef = useRef<Set<string>>(new Set());
  const initialLoadedRef = useRef(false);

  const fetchOverview = useCallback(async () => {
    const response = await fetch("/api/admin/overview", { cache: "no-store" });
    if (response.status === 401) {
      router.push("/admin/login");
      return null;
    }
    const data = (await response.json()) as {
      restaurants?: AdminRestaurant[];
      subscriptions?: AdminSubscriptionRequest[];
      promotions?: AdminPromotionRequest[];
      deletionRequests?: AdminDeletionRequest[];
      users?: AdminUser[];
      liveVisitors?: AdminLiveVisitors;
      error?: string;
    };
    if (!response.ok) {
      throw new Error(data.error ?? "Could not load admin data.");
    }
    return {
      restaurants: data.restaurants ?? [],
      subscriptions: data.subscriptions ?? [],
      promotions: data.promotions ?? [],
      deletionRequests: data.deletionRequests ?? [],
      users: data.users ?? [],
      liveVisitors: data.liveVisitors ?? {
        totalOnline: 0,
        loggedInOnline: 0,
        guestOnline: 0,
        activePages: [],
      },
    };
  }, [router]);

  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const ordersInitializedRef = useRef(false);

  const fetchOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const res = await fetch("/api/admin/orders", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { orders?: AdminOrderRecord[] };
        const nextOrders = data.orders ?? [];
        if (ordersInitializedRef.current) {
          const hasNewOrder = nextOrders.some(
            (o) => !knownOrderIdsRef.current.has(o.id)
          );
          if (hasNewOrder && soundEnabled) {
            playAdminAlertChime();
          }
        }
        knownOrderIdsRef.current = new Set(nextOrders.map((o) => o.id));
        ordersInitializedRef.current = true;
        setOrders(nextOrders);
      }
    } catch {
      // Ignore transient poll errors
    } finally {
      setOrdersLoading(false);
    }
  }, [soundEnabled]);

  useEffect(() => {
    let active = true;
    void fetchOrders();
    fetchOverview()
      .then((data) => {
        if (!active || !data) return;
        setRestaurants(data.restaurants);
        knownRestaurantIdsRef.current = new Set(
          data.restaurants.map((r) => r.id)
        );
        initialLoadedRef.current = true;
        setSubscriptions(data.subscriptions);
        setPromotions(data.promotions);
        setDeletionRequests(data.deletionRequests);
        setUsers(data.users);
        setLiveVisitors(data.liveVisitors);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load admin data."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    fetch("/api/admin/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          d: {
            settings?: {
              referralEnabled?: boolean;
              engagementEngineEnabled?: boolean;
              engagementWhatsappEnabled?: boolean;
            };
            engagementStats?: {
              sentLast24h: number;
              pushSubscribers: number;
              noOrderCustomers: number;
              totalCustomers: number;
              vapidConfigured: boolean;
              openAreas: Array<{
                slug: string;
                areaName: string;
                openCount: number;
              }>;
            };
          } | null
        ) => {
          if (!active || !d) return;
          if (typeof d.settings?.referralEnabled === "boolean") {
            setReferralEnabled(d.settings.referralEnabled);
          }
          if (typeof d.settings?.engagementEngineEnabled === "boolean") {
            setEngagementEngineEnabled(d.settings.engagementEngineEnabled);
          }
          if (typeof d.settings?.engagementWhatsappEnabled === "boolean") {
            setEngagementWhatsappEnabled(d.settings.engagementWhatsappEnabled);
          }
          if (d.engagementStats) {
            setEngagementStats(d.engagementStats);
          }
        }
      )
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [fetchOverview]);

  // 10-second Real-Time Check for New Restaurants & Requests
  useEffect(() => {
    if (!autoRefresh) return;

    const timer = window.setInterval(async () => {
      try {
        const data = await fetchOverview();
        if (!data) return;

        if (initialLoadedRef.current) {
          const hasNew = data.restaurants.some(
            (r) => !knownRestaurantIdsRef.current.has(r.id)
          );
          if (hasNew) {
            if (soundEnabled) playAdminAlertChime();
            setNewRestaurantToast(true);
            window.setTimeout(() => setNewRestaurantToast(false), 5000);
          }
        }
        knownRestaurantIdsRef.current = new Set(
          data.restaurants.map((r) => r.id)
        );
        initialLoadedRef.current = true;
        setRestaurants(data.restaurants);
        setSubscriptions(data.subscriptions);
        setPromotions(data.promotions);
        setDeletionRequests(data.deletionRequests);
        setUsers(data.users);
        setLiveVisitors(data.liveVisitors);
      } catch {
        // Ignore transient poll errors
      }
    }, 10_000);

    return () => window.clearInterval(timer);
  }, [autoRefresh, soundEnabled, fetchOverview]);

  // 5-second Real-Time Poll for All Orders (no manual refresh needed)
  useEffect(() => {
    if (!autoRefresh) return;
    const orderTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchOrders();
      }
    }, 5_000);
    return () => window.clearInterval(orderTimer);
  }, [autoRefresh, fetchOrders]);

  async function handleAdminOrderStatus(orderId: string, status: string) {
    setUpdatingOrderId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status } : o))
        );
      }
    } catch {
      // Ignore network errors
    } finally {
      setUpdatingOrderId(null);
    }
  }

    async function handleRefresh() {
    setLoading(true);
    setError(null);
    void fetchOrders();
    try {
      const data = await fetchOverview();
      if (data) {
        setRestaurants(data.restaurants);
        knownRestaurantIdsRef.current = new Set(
          data.restaurants.map((r) => r.id)
        );
        setSubscriptions(data.subscriptions);
        setPromotions(data.promotions);
        setDeletionRequests(data.deletionRequests);
        setUsers(data.users);
        setLiveVisitors(data.liveVisitors);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to refresh.");
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleBlockUser(user: AdminUser) {
    setBusyId(user.id);
    try {
      const currentlyBlocked = user.isBlocked || user.isTempBlocked;
      const nextBlocked = !currentlyBlocked;
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isBlocked: nextBlocked }),
      });
      if (res.ok) {
        setUsers((prev) =>
          prev.map((u) =>
            u.id === user.id
              ? {
                  ...u,
                  isBlocked: nextBlocked,
                  isTempBlocked: nextBlocked ? u.isTempBlocked : false,
                  tempBlockedUntil: nextBlocked ? u.tempBlockedUntil : null,
                  blockReason: nextBlocked ? "Blocked by Super Admin" : null,
                  isOnline: nextBlocked ? false : u.isOnline,
                }
              : u
          )
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleActive(restaurant: AdminRestaurant) {
    setBusyId(restaurant.id);
    try {
      const nextActive = !restaurant.isActive;
      const res = await fetch(`/api/admin/restaurants/${restaurant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextActive }),
      });
      if (res.ok) {
        setRestaurants((prev) =>
          prev.map((r) =>
            r.id === restaurant.id ? { ...r, isActive: nextActive } : r
          )
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleDineInDeal(restaurant: AdminRestaurant) {
    setBusyId(restaurant.id);
    try {
      const nextDays = restaurant.dineInDealActive ? 0 : 3;
      const res = await fetch(`/api/admin/restaurants/${restaurant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dineInDealDays: nextDays }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          dineInDealActive?: boolean;
          dineInDealExpiresAt?: string | null;
        };
        setRestaurants((prev) =>
          prev.map((r) =>
            r.id === restaurant.id
              ? {
                  ...r,
                  dineInDealActive: Boolean(data.dineInDealActive),
                  dineInDealExpiresAt: data.dineInDealExpiresAt ?? null,
                }
              : r
          )
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleOnlinePayment(restaurant: AdminRestaurant) {
    setBusyId(restaurant.id);
    try {
      const nextAllowed = !restaurant.onlinePaymentAllowed;
      const res = await fetch(`/api/admin/restaurants/${restaurant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ onlinePaymentAllowed: nextAllowed }),
      });
      if (res.ok) {
        setRestaurants((prev) =>
          prev.map((r) =>
            r.id === restaurant.id
              ? {
                  ...r,
                  onlinePaymentAllowed: nextAllowed,
                  onlinePaymentEnabled: nextAllowed
                    ? r.onlinePaymentEnabled
                    : false,
                }
              : r
          )
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleSponsor(restaurantId: string, sponsorDays: 0 | 3 | 6) {
    setBusyId(restaurantId);
    try {
      const res = await fetch(`/api/admin/restaurants/${restaurantId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sponsorDays }),
      });
      if (res.ok) {
        setRestaurants((prev) =>
          prev.map((r) =>
            r.id === restaurantId
              ? { ...r, isSponsored: sponsorDays > 0 }
              : r
          )
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleRequestAction(
    type: "subscription" | "promotion" | "deletion",
    id: string,
    action: "approve" | "reject"
  ) {
    setBusyId(id);
    try {
      const res = await fetch("/api/admin/requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, id, action }),
      });
      if (res.ok) {
        setConfirmDeleteId(null);
        await handleRefresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleReferralSystem() {
    const prev = referralEnabled;
    const next = !referralEnabled;
    setReferralEnabled(next);
    setSavingSettings(true);
    setSettingsNotice(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referralEnabled: next }),
      });
      if (!res.ok) {
        setReferralEnabled(prev);
        return;
      }
      setSettingsNotice(
        next
          ? "Referral Program is now LIVE across Khaofox (Signup, Profile & Referral page)."
          : "Referral Program is now TURNED OFF across Khaofox."
      );
    } catch {
      setReferralEnabled(prev);
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleToggleEngagementSetting(
    key: "engagementEngineEnabled" | "engagementWhatsappEnabled"
  ) {
    const prev =
      key === "engagementEngineEnabled"
        ? engagementEngineEnabled
        : engagementWhatsappEnabled;
    const next = !prev;
    if (key === "engagementEngineEnabled") setEngagementEngineEnabled(next);
    else setEngagementWhatsappEnabled(next);
    setSavingSettings(true);
    setSettingsNotice(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: next }),
      });
      if (!res.ok) {
        if (key === "engagementEngineEnabled") setEngagementEngineEnabled(prev);
        else setEngagementWhatsappEnabled(prev);
        return;
      }
      setSettingsNotice(
        key === "engagementEngineEnabled"
          ? next
            ? "24-Hour Location Craving Notification Engine is now ACTIVE."
            : "24-Hour Notification Engine has been paused."
          : next
          ? "WhatsApp Craving Nudges are now ENABLED for the daily engine."
          : "WhatsApp Craving Nudges are now OFF (In-App + Web Push only)."
      );
    } catch {
      if (key === "engagementEngineEnabled") setEngagementEngineEnabled(prev);
      else setEngagementWhatsappEnabled(prev);
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleRunEngagementEngineNow() {
    setRunningEngine(true);
    setEngineRunMessage(null);
    try {
      const res = await fetch("/api/cron/engagement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        summary?: {
          skippedReason?: string;
          evaluatedCustomers: number;
          sentTotal: number;
          welcomeSent: number;
          dailyCravingSent: number;
          pushDelivered: number;
          whatsappDelivered: number;
        };
      };
      if (!res.ok || !data.summary) {
        setEngineRunMessage(data.error ?? "Failed to run notification engine.");
        return;
      }
      const s = data.summary;
      if (s.skippedReason) {
        setEngineRunMessage(s.skippedReason);
      } else {
        setEngineRunMessage(
          `Engine run complete: ${s.sentTotal} notified (${s.welcomeSent} new no-order, ${s.dailyCravingSent} daily craving) • Push: ${s.pushDelivered} • WhatsApp: ${s.whatsappDelivered}`
        );
      }
      // Refresh live stats
      const statsRes = await fetch("/api/admin/settings", { cache: "no-store" });
      if (statsRes.ok) {
        const refreshed = (await statsRes.json()) as {
          engagementStats?: typeof engagementStats;
        };
        if (refreshed.engagementStats) {
          setEngagementStats(refreshed.engagementStats);
        }
      }
    } catch {
      setEngineRunMessage("Network error while running notification engine.");
    } finally {
      setRunningEngine(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  const pendingRestaurants = restaurants.filter((r) => !r.isActive);
  const pendingRestaurantsCount = pendingRestaurants.length;
  const activeRestaurantsCount = restaurants.filter((r) => r.isActive).length;
  const sponsoredCount = restaurants.filter((r) => r.isSponsored).length;
  const onlineUsersCount = users.filter((u) => u.isOnline).length;
  const blockedUsersCount = users.filter(
    (u) => u.isBlocked || u.isTempBlocked
  ).length;
  const pendingDeletionsCount = deletionRequests.filter(
    (d) => d.status === "pending"
  ).length;

  const filteredUsers = users.filter((u) => {
    if (userFilter === "online" && !u.isOnline) return false;
    if (userFilter === "blocked" && !u.isBlocked && !u.isTempBlocked) return false;
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.defaultAddress ?? "").toLowerCase().includes(q)
    );
  });

  const filteredRestaurants = restaurants.filter((r) => {
    if (statusFilter === "pending") return !r.isActive;
    if (statusFilter === "active") return r.isActive;
    if (statusFilter === "sponsored") return r.isSponsored;
    return true;
  });

  function renderRestaurantCard(restaurant: AdminRestaurant) {
    const joinedDate = new Date(restaurant.createdAt);
    const freeUntil = new Date(joinedDate);
    freeUntil.setMonth(freeUntil.getMonth() + 2);
    const msLeft = freeUntil.getTime() - new Date().getTime();
    const daysLeft = Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));

    return (
      <article
        key={restaurant.id}
        className="flex min-w-0 flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-2xs transition hover:border-rose-200 hover:shadow-sm sm:p-5"
      >
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h2 className="min-w-0 break-words text-sm font-bold text-zinc-900 sm:text-base">
              {restaurant.name}
            </h2>
            {restaurant.isActive ? (
              <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                Approved
              </span>
            ) : (
              <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                Pending
              </span>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                daysLeft > 0
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {daysLeft > 0
                ? `2-Month Free (${daysLeft}d left)`
                : "2-Month Free Trial Ended"}
            </span>
            {restaurant.isSponsored && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-[#E4002B]">
                <Sparkles className="h-3 w-3" />
                Sponsored
              </span>
            )}
            {restaurant.offerText && (
              <span className="max-w-full truncate rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700">
                {restaurant.offerText}
              </span>
            )}
          </div>

          <div className="mt-3 space-y-1.5 text-xs text-zinc-600">
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <span className="truncate">{restaurant.areaName}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <span className="break-all font-mono">{restaurant.phone}</span>
            </p>
            <p className="text-[11px] text-zinc-500">
              Joined: <strong>{joinedDate.toLocaleDateString()}</strong> • Free
              until: <strong>{freeUntil.toLocaleDateString()}</strong>
            </p>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-zinc-50 p-2.5 text-center text-xs">
            <div>
              <p className="text-[11px] text-zinc-400">Menu</p>
              <p className="font-bold text-zinc-900">{restaurant.menuCount}</p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-400">Orders</p>
              <p className="font-bold text-zinc-900">{restaurant.orderCount}</p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-400">Delivery</p>
              <p className="font-bold text-zinc-900">
                {restaurant.deliveryTimeMins}m
              </p>
            </div>
          </div>

          {/* Super Admin Gate: EasyPaisa / JazzCash Online Payment Permission */}
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/80 px-3 py-2">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-800">
                <CreditCard className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="truncate">EasyPaisa / JazzCash</span>
              </p>
              <p className="text-[10px] text-zinc-500">
                {restaurant.onlinePaymentAllowed
                  ? restaurant.onlinePaymentEnabled
                    ? "Allowed • Active on storefront"
                    : "Allowed • Visible in Partner Settings"
                  : "Locked • Cash on Delivery only"}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={restaurant.onlinePaymentAllowed}
              aria-label={`Toggle EasyPaisa/JazzCash permission for ${restaurant.name}`}
              disabled={busyId === restaurant.id}
              onClick={() => void handleToggleOnlinePayment(restaurant)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                restaurant.onlinePaymentAllowed
                  ? "bg-emerald-600"
                  : "bg-zinc-300"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  restaurant.onlinePaymentAllowed
                    ? "translate-x-6"
                    : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* 3-Day Dine-In Only Deal Toggle */}
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span className="truncate">3-Day Dine-In Deal (All Large Rs. 1,000)</span>
              </p>
              <p className="text-[10px] text-amber-700">
                {restaurant.dineInDealActive
                  ? restaurant.dineInDealExpiresAt
                    ? `ON • Auto-off ${new Date(
                        restaurant.dineInDealExpiresAt
                      ).toLocaleDateString("en-PK", {
                        day: "2-digit",
                        month: "short",
                        timeZone: "Asia/Karachi",
                      })}`
                    : "ON • Active on site"
                  : "OFF • Click to enable for 3 days"}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={restaurant.dineInDealActive}
              aria-label={`Toggle 3-Day Dine-In Deal for ${restaurant.name}`}
              disabled={busyId === restaurant.id}
              onClick={() => void handleToggleDineInDeal(restaurant)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                restaurant.dineInDealActive ? "bg-amber-600" : "bg-zinc-300"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  restaurant.dineInDealActive ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Owner Tax Responsibility Declaration Status + Report */}
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/80 px-3 py-2">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-800">
                <FileCheck2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    restaurant.taxAgreementAccepted
                      ? "text-emerald-600"
                      : "text-amber-600"
                  }`}
                />
                <span className="truncate">
                  {restaurant.taxAgreementAccepted
                    ? "Tax Declaration Signed"
                    : "Tax Declaration Pending"}
                </span>
              </p>
              <p className="truncate text-[10px] text-zinc-500">
                {restaurant.taxAgreementAccepted
                  ? `${restaurant.taxAgreementOwnerName ?? "Owner"} • ${
                      restaurant.taxAgreementAcceptedAt
                        ? new Date(
                            restaurant.taxAgreementAcceptedAt
                          ).toLocaleDateString("en-PK", {
                            timeZone: "Asia/Karachi",
                          })
                        : ""
                    }`
                  : "Prompts owner on next login"}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setTaxReportModal({
                  accepted: restaurant.taxAgreementAccepted,
                  acceptedAt: restaurant.taxAgreementAcceptedAt,
                  ownerName: restaurant.taxAgreementOwnerName,
                  cnicOrNtn: restaurant.taxAgreementCnic,
                  acceptedIp: restaurant.taxAgreementIp,
                  version: restaurant.taxAgreementVersion || "v1.0",
                  restaurantName: restaurant.name,
                  areaName: restaurant.areaName,
                  phone: restaurant.phone,
                  referenceId: `KF-TAX-${restaurant.id.slice(0, 8).toUpperCase()}`,
                })
              }
              className="shrink-0 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-[#E4002B]"
            >
              Report
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3">
          <button
            type="button"
            disabled={busyId === restaurant.id}
            onClick={() => void handleToggleActive(restaurant)}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${
              restaurant.isActive
                ? "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                : "bg-emerald-600 text-white hover:bg-emerald-700"
            }`}
          >
            {restaurant.isActive ? (
              <>
                <XCircle className="h-3.5 w-3.5" />
                <span>Suspend</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Approve</span>
              </>
            )}
          </button>

          {restaurant.isSponsored ? (
            <button
              type="button"
              disabled={busyId === restaurant.id}
              onClick={() => void handleSponsor(restaurant.id, 0)}
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-[#E4002B] hover:bg-rose-100 disabled:opacity-50"
            >
              Stop Ad
            </button>
          ) : (
            <button
              type="button"
              disabled={busyId === restaurant.id}
              onClick={() => void handleSponsor(restaurant.id, 6)}
              className="rounded-xl bg-[#E4002B] px-3 py-2 text-xs font-bold text-white hover:bg-[#C20024] disabled:opacity-50"
            >
              Sponsor 6d
            </button>
          )}

          {restaurant.isActive && (
            <Link
              href={`/restaurants/${restaurant.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View ${restaurant.name}`}
              className="inline-flex items-center justify-center rounded-xl border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </article>
    );
  }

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
        className={`fixed inset-y-0 left-0 z-40 flex h-dvh w-64 max-w-[85vw] flex-col overflow-hidden border-r border-zinc-200 bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:translate-x-0 ${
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
              className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="border-b border-zinc-100 px-5 py-3">
            <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
              <ShieldCheck className="h-3.5 w-3.5 text-[#FF4D94]" />
              Super Admin
            </span>
            <p className="mt-1.5 truncate text-xs text-zinc-500">
              {session.email}
            </p>
          </div>
        </div>

        <nav
          className="no-scrollbar flex-1 space-y-1 overflow-y-auto p-3"
          aria-label="Super Admin Navigation"
        >
            <button
              type="button"
              onClick={() => {
                setActiveTab("verification");
                setSidebarOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "verification"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Clock className="h-4 w-4" />
                <span>New Verification</span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  pendingRestaurantsCount > 0
                    ? "bg-amber-100 text-amber-800"
                    : "bg-white text-zinc-600 shadow-2xs"
                }`}
              >
                {pendingRestaurantsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("restaurants");
                setSidebarOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "restaurants"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Store className="h-4 w-4" />
                <span>All Restaurants</span>
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold shadow-2xs">
                {restaurants.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("orders");
                setSidebarOpen(false);
                void fetchOrders();
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "orders"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ShoppingBag className="h-4 w-4" />
                <span>Today&apos;s Orders</span>
              </span>
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-[#E4002B]">
                {orders.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("users");
                setSidebarOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "users"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Users className="h-4 w-4" />
                <span>Users &amp; Visitors</span>
              </span>
              <span className="flex items-center gap-1">
                {onlineUsersCount > 0 && (
                  <span
                    title={`${onlineUsersCount} online right now`}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {onlineUsersCount}
                  </span>
                )}
                <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold shadow-2xs">
                  {users.length}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("banners");
                setSidebarOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "banners"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4" />
                <span>Flash Banners</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("subscriptions");
                setSidebarOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "subscriptions"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <CreditCard className="h-4 w-4" />
                <span>Subscriptions</span>
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold shadow-2xs">
                {subscriptions.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("promotions");
                setSidebarOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "promotions"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Megaphone className="h-4 w-4" />
                <span>Promotions &amp; Ads</span>
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold shadow-2xs">
                {promotions.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("deletions");
                setSidebarOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "deletions"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Trash2 className="h-4 w-4" />
                <span>Delete Requests</span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  pendingDeletionsCount > 0
                    ? "bg-rose-100 text-[#E4002B]"
                    : "bg-white text-zinc-600 shadow-2xs"
                }`}
              >
                {pendingDeletionsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("settings");
                setSidebarOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === "settings"
                  ? "bg-rose-50 text-[#E4002B]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Settings className="h-4 w-4" />
                <span>Platform Settings</span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  referralEnabled
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-zinc-200 text-zinc-600"
                }`}
              >
                {referralEnabled ? "Ref ON" : "Ref OFF"}
              </span>
            </button>

            <div className="my-3 border-t border-zinc-100" />

            <Link
              href="/"
              className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100"
            >
              <ExternalLink className="h-4 w-4" />
              <span>View Marketplace</span>
            </Link>
          </nav>

        <div className="shrink-0 border-t border-zinc-100 bg-white p-3">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#E4002B] transition hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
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
              <h1 className="truncate text-sm font-extrabold text-zinc-900 sm:text-lg">
                {activeTab === "verification"
                  ? "New Restaurant Verification"
                  : activeTab === "restaurants"
                  ? "All Restaurants"
                  : activeTab === "orders"
                  ? "Today's Live Orders (All Shops)"
                  : activeTab === "users"
                  ? "Users & Live Site Visitors"
                  : activeTab === "subscriptions"
                  ? "Monthly Subscriptions"
                  : activeTab === "deletions"
                  ? "Restaurant Delete Requests"
                  : activeTab === "banners"
                  ? "Homepage Flash Banners"
                  : activeTab === "settings"
                  ? "Platform Settings"
                  : "Promotions & Sponsor Ads"}
              </h1>
            </div>

            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={loading}
              aria-label="Refresh admin data"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[5px] border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 sm:hidden"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>

            <div className="hidden flex-wrap items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => setActiveTab("users")}
                title="Real-time visitors currently active on your site"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
              >
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                </span>
                <span>{liveVisitors.totalOnline} Live Visitors</span>
              </button>

              <button
                type="button"
                onClick={() => setAutoRefresh((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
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
                <span>Live 10s</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) playAdminAlertChime();
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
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
                onClick={() => void handleRefresh()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Mobile Compact Status Strip */}
          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto sm:hidden">
            <button
              type="button"
              onClick={() => setActiveTab("users")}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[5px] border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>{liveVisitors.totalOnline} Live</span>
            </button>
            <button
              type="button"
              onClick={() => setAutoRefresh((prev) => !prev)}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[5px] border px-2.5 py-1 text-[11px] font-semibold ${
                autoRefresh
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-zinc-200 bg-white text-zinc-600"
              }`}
            >
              <span>{autoRefresh ? "Auto 10s" : "Paused"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playAdminAlertChime();
              }}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[5px] border px-2.5 py-1 text-[11px] font-semibold ${
                soundEnabled
                  ? "border-amber-200 bg-amber-50 text-[#B45309]"
                  : "border-zinc-200 bg-white text-zinc-500"
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-3 w-3" />
              ) : (
                <VolumeX className="h-3 w-3" />
              )}
              <span>{soundEnabled ? "Sound" : "Muted"}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-4 pb-24 sm:px-4 sm:py-6 lg:px-8 lg:pb-8">
          {newRestaurantToast && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-[#B45309]">
              <Bell className="h-4 w-4 text-[#E4002B]" />
              <span>New restaurant registered! Review and approve below.</span>
            </div>
          )}

          {/* Stats Row */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
            <div className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4">
              <p className="truncate text-[11px] font-medium text-zinc-500 sm:text-xs">
                Total Restaurants
              </p>
              <p className="mt-1 text-xl font-extrabold text-zinc-900 sm:text-2xl">
                {restaurants.length}
              </p>
            </div>
            <div className="min-w-0 rounded-2xl border border-amber-200 bg-white p-3 sm:p-4">
              <p className="truncate text-[11px] font-medium text-amber-700 sm:text-xs">
                Pending Approval
              </p>
              <p className="mt-1 text-xl font-extrabold text-amber-600 sm:text-2xl">
                {pendingRestaurantsCount}
              </p>
            </div>
            <div className="min-w-0 rounded-2xl border border-emerald-200 bg-white p-3 sm:p-4">
              <p className="truncate text-[11px] font-medium text-emerald-700 sm:text-xs">
                Live Approved
              </p>
              <p className="mt-1 text-xl font-extrabold text-emerald-600 sm:text-2xl">
                {activeRestaurantsCount}
              </p>
            </div>
            <div className="min-w-0 rounded-2xl border border-rose-200 bg-white p-3 sm:p-4">
              <p className="truncate text-[11px] font-medium text-[#E4002B] sm:text-xs">
                Active Sponsor Ads
              </p>
              <p className="mt-1 text-xl font-extrabold text-[#E4002B] sm:text-2xl">
                {sponsoredCount}
              </p>
            </div>
          </div>

          {error && (
            <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          {/* TAB 1: NEW VERIFICATION */}
          {activeTab === "verification" && (
            <div className="mt-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-zinc-700">
                  Pending Approval ({pendingRestaurantsCount})
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("restaurants")}
                  className="text-xs font-semibold text-[#E4002B] hover:underline"
                >
                  View All Restaurants →
                </button>
              </div>

              <div className="mt-4">
                {loading ? (
                  <div className="flex justify-center py-12">
                    <div className="h-9 w-9 animate-spin rounded-full border-4 border-zinc-200 border-t-[#E4002B]" />
                  </div>
                ) : pendingRestaurants.length === 0 ? (
                  <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
                    All caught up! No new restaurants waiting for verification.
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {pendingRestaurants.map((restaurant) =>
                      renderRestaurantCard(restaurant)
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ALL RESTAURANTS */}
          {activeTab === "restaurants" && (
            <div className="mt-5 sm:mt-6">
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "active", label: "Approved" },
                    { id: "pending", label: "Pending" },
                    { id: "sponsored", label: "Sponsored" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      statusFilter === f.id
                        ? "bg-[#E4002B] text-white"
                        : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="mt-4">
                {loading ? (
                  <div className="flex justify-center py-12">
                    <div className="h-9 w-9 animate-spin rounded-full border-4 border-zinc-200 border-t-[#E4002B]" />
                  </div>
                ) : filteredRestaurants.length === 0 ? (
                  <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
                    No restaurants in this filter.
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredRestaurants.map((restaurant) =>
                      renderRestaurantCard(restaurant)
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: SUBSCRIPTION REQUESTS */}
          {activeTab === "subscriptions" && (
            <div className="mt-5 space-y-3 sm:mt-6">
              {subscriptions.length === 0 ? (
                <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 sm:p-10">
                  No subscription renewal requests yet.
                </div>
              ) : (
                subscriptions.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-5"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-bold text-zinc-900">
                        {req.restaurantName}{" "}
                        <span className="text-xs font-medium text-zinc-500">
                          ({req.areaName})
                        </span>
                      </p>
                      <p className="mt-1 break-words text-xs text-zinc-600">
                        TxID:{" "}
                        <strong className="break-all font-mono">
                          {req.transactionId}
                        </strong>{" "}
                        • Rs. {req.amountPkr.toLocaleString()} •{" "}
                        <span className="font-bold uppercase">{req.status}</span>
                      </p>
                    </div>

                    {req.status === "pending" && (
                      <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() =>
                            void handleRequestAction(
                              "subscription",
                              req.id,
                              "approve"
                            )
                          }
                          className="rounded-xl bg-emerald-600 px-3.5 py-2 text-center text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() =>
                            void handleRequestAction(
                              "subscription",
                              req.id,
                              "reject"
                            )
                          }
                          className="rounded-xl border border-zinc-200 px-3.5 py-2 text-center text-xs font-semibold text-zinc-600 hover:bg-zinc-100 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 3: PROMOTION / SPONSOR AD REQUESTS */}
          {activeTab === "promotions" && (
            <div className="mt-5 space-y-3 sm:mt-6">
              {promotions.length === 0 ? (
                <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 sm:p-10">
                  No sponsor ad requests yet.
                </div>
              ) : (
                promotions.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-5"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-bold text-zinc-900">
                        {req.restaurantName}{" "}
                        <span className="text-xs font-medium text-zinc-500">
                          ({req.areaName})
                        </span>
                      </p>
                      <p className="mt-1 break-words text-xs text-zinc-600">
                        TxID:{" "}
                        <strong className="break-all font-mono">
                          {req.transactionId}
                        </strong>{" "}
                        • {req.days} Days (Rs.{" "}
                        {req.amountPkr.toLocaleString()}) •{" "}
                        <span className="font-bold uppercase">{req.status}</span>
                      </p>
                    </div>

                    {req.status === "pending" && (
                      <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() =>
                            void handleRequestAction(
                              "promotion",
                              req.id,
                              "approve"
                            )
                          }
                          className="rounded-xl bg-[#E4002B] px-3.5 py-2 text-center text-xs font-bold text-white hover:bg-[#C20024] disabled:opacity-50"
                        >
                          Approve &amp; Activate
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() =>
                            void handleRequestAction(
                              "promotion",
                              req.id,
                              "reject"
                            )
                          }
                          className="rounded-xl border border-zinc-200 px-3.5 py-2 text-center text-xs font-semibold text-zinc-600 hover:bg-zinc-100 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB: USERS & REAL-TIME VISITORS */}
          {activeTab === "users" && (
            <div className="mt-5 space-y-4 sm:mt-6 sm:space-y-5">
              {/* Live Visitors & Users KPI Cards */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
                <div className="min-w-0 rounded-2xl border border-emerald-200 bg-white p-3 sm:p-4">
                  <div className="flex items-center justify-between gap-1">
                    <p className="truncate text-[11px] font-semibold text-emerald-700 sm:text-xs">
                      Live Visitors Now
                    </p>
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    </span>
                  </div>
                  <p className="mt-1 text-xl font-extrabold text-emerald-600 sm:text-2xl">
                    {liveVisitors.totalOnline}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-zinc-500 sm:text-[11px]">
                    {liveVisitors.loggedInOnline} logged-in •{" "}
                    {liveVisitors.guestOnline} guests
                  </p>
                </div>

                <div className="min-w-0 rounded-2xl border border-emerald-200/70 bg-white p-3 sm:p-4">
                  <p className="truncate text-[11px] font-medium text-zinc-500 sm:text-xs">
                    Active Logged-In
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xl font-extrabold text-zinc-900 sm:gap-2 sm:text-2xl">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500 sm:h-3 sm:w-3" />
                    <span>{onlineUsersCount}</span>
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-zinc-500 sm:text-[11px]">
                    Active in last 90s
                  </p>
                </div>

                <div className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4">
                  <p className="truncate text-[11px] font-medium text-zinc-500 sm:text-xs">
                    Registered Users
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-zinc-900 sm:text-2xl">
                    {users.length}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-zinc-500 sm:text-[11px]">
                    WhatsApp &amp; Email
                  </p>
                </div>

                <div className="min-w-0 rounded-2xl border border-rose-200 bg-white p-3 sm:p-4">
                  <p className="truncate text-[11px] font-medium text-[#E4002B] sm:text-xs">
                    Blocked Users
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-[#E4002B] sm:text-2xl">
                    {blockedUsersCount}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-zinc-500 sm:text-[11px]">
                    Cannot login or order
                  </p>
                </div>
              </div>

              {/* Active Pages Breakdown */}
              {liveVisitors.activePages.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-emerald-200/70 bg-emerald-50/50 px-3 py-2.5 text-xs sm:gap-2 sm:px-4 sm:py-3">
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
                    <Activity className="h-3.5 w-3.5 shrink-0" />
                    <span>Live Pages:</span>
                  </span>
                  {liveVisitors.activePages.map((pg) => (
                    <span
                      key={pg.path}
                      className="inline-flex max-w-full items-center gap-1 rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-700"
                    >
                      <Eye className="h-3 w-3 shrink-0 text-emerald-600" />
                      <span className="truncate">{pg.path}</span>
                      <strong className="shrink-0 text-emerald-700">({pg.count})</strong>
                    </span>
                  ))}
                </div>
              )}

              {/* Search & Filter Controls */}
              <div className="flex flex-col gap-2.5 rounded-2xl border border-zinc-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4">
                <div className="relative w-full sm:min-w-[220px] sm:flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search user by name, phone, email or address..."
                    className="w-full rounded-xl border border-zinc-200 py-2 pr-3 pl-9 text-xs outline-none focus:border-[#E4002B] sm:text-sm"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap">
                  {(
                    [
                      { id: "all", label: `All (${users.length})` },
                      { id: "online", label: `Online (${onlineUsersCount})` },
                      { id: "blocked", label: `Blocked (${blockedUsersCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setUserFilter(f.id)}
                      className={`truncate rounded-xl px-2.5 py-1.5 text-center text-[11px] font-bold transition sm:px-3 sm:text-xs ${
                        userFilter === f.id
                          ? "bg-[#E4002B] text-white"
                          : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Users List */}
              {filteredUsers.length === 0 ? (
                <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 sm:p-10">
                  No users match your filter.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
                  {filteredUsers.map((user) => {
                    const initial = (user.name.trim()[0] || "U").toUpperCase();
                    return (
                      <article
                        key={user.id}
                        className={`flex min-w-0 flex-col justify-between rounded-2xl border bg-white p-3.5 shadow-2xs transition sm:p-4 ${
                          user.isBlocked
                            ? "border-rose-200 bg-rose-50/30"
                            : user.isOnline
                            ? "border-emerald-200"
                            : "border-zinc-200"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                              {/* Avatar with Real-Time Active Green Circle */}
                              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-sm font-extrabold text-white">
                                {initial}
                                <span
                                  title={
                                    user.isOnline
                                      ? "Active Online Now"
                                      : "Offline"
                                  }
                                  className={`absolute -right-0.5 -bottom-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white ${
                                    user.isOnline
                                      ? "bg-emerald-500"
                                      : "bg-zinc-300"
                                  }`}
                                >
                                  {user.isOnline && (
                                    <span className="h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                                  )}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <h3 className="truncate text-sm font-bold text-zinc-900">
                                  {user.name}
                                </h3>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                  {user.isOnline ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                      Online Now
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-medium text-zinc-400">
                                      {user.lastSeenAt
                                        ? `Last seen ${new Date(
                                            user.lastSeenAt
                                          ).toLocaleString("en-PK", {
                                            timeZone: "Asia/Karachi",
                                          })}`
                                        : "Offline"}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-col items-end gap-1">
                              {user.isBlocked ? (
                                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-[#E4002B]">
                                  Blocked
                                </span>
                              ) : user.isTempBlocked ? (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                                  Temp Blocked
                                </span>
                              ) : (
                                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-600">
                                  {user.loginMethod}
                                </span>
                              )}
                              {user.cancelledCount > 0 && (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${
                                    user.cancelledCount >= 3
                                      ? "bg-rose-100 text-[#E4002B]"
                                      : "bg-amber-50 text-amber-700"
                                  }`}
                                >
                                  {user.cancelledCount}/3 Cancels
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 space-y-1.5 rounded-xl bg-zinc-50 p-2.5 text-xs text-zinc-700">
                            <p className="flex items-center gap-1.5">
                              <Phone className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                              <span className="font-mono font-semibold">
                                {user.phone}
                              </span>
                            </p>
                            {user.loginMethod === "Email" && (
                              <p className="flex items-center gap-1.5 truncate">
                                <Mail className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                                <span className="truncate">{user.email}</span>
                              </p>
                            )}
                            {user.defaultAddress && (
                              <p className="flex items-start gap-1.5">
                                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E4002B]" />
                                <span className="line-clamp-2">
                                  {user.defaultAddress}
                                </span>
                              </p>
                            )}
                            <p className="text-[11px] text-zinc-500">
                              Joined:{" "}
                              <strong>
                                {new Date(user.createdAt).toLocaleDateString(
                                  "en-PK",
                                  { timeZone: "Asia/Karachi" }
                                )}
                              </strong>
                            </p>
                          </div>

                          <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-zinc-50 p-2 text-center text-xs">
                            <div>
                              <p className="text-[10px] text-zinc-400">Orders</p>
                              <p className="font-extrabold text-zinc-900">
                                {user.orderCount}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-zinc-400">
                                Total Spent
                              </p>
                              <p className="font-extrabold text-[#E4002B]">
                                Rs. {user.totalSpentPkr.toLocaleString()}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedActivityUser({
                                id: user.id,
                                name: user.name,
                              })
                            }
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs font-bold text-zinc-800 transition hover:border-rose-200 hover:bg-rose-50 hover:text-[#E4002B]"
                          >
                            <Activity className="h-3.5 w-3.5 shrink-0" />
                            <span>Activity</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === user.id}
                            onClick={() => void handleToggleBlockUser(user)}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition disabled:opacity-50 ${
                              user.isBlocked || user.isTempBlocked
                                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                : "border border-rose-200 bg-rose-50 text-[#E4002B] hover:bg-rose-100"
                            }`}
                          >
                            {user.isBlocked || user.isTempBlocked ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                <span>Unblock</span>
                              </>
                            ) : (
                              <>
                                <Ban className="h-3.5 w-3.5 shrink-0" />
                                <span>Block</span>
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB: RESTAURANT DELETE REQUESTS (ADMIN APPROVAL REQUIRED) */}
          {activeTab === "deletions" && (
            <div className="mt-5 space-y-3 sm:mt-6">
              {deletionRequests.length === 0 ? (
                <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 sm:p-10">
                  No restaurant deletion requests right now.
                </div>
              ) : (
                deletionRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col gap-3 rounded-2xl border border-rose-200/80 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="break-words text-sm font-extrabold text-zinc-900">
                          {req.restaurantName}{" "}
                          <span className="text-xs font-medium text-zinc-500">
                            ({req.areaName})
                          </span>
                        </p>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            req.status === "pending"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-zinc-100 text-zinc-600"
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="break-words text-xs text-zinc-600">
                        Phone: <strong className="break-all font-mono">{req.phone}</strong>{" "}
                        • {req.menuCount} Menu Items • {req.orderCount} Orders •
                        Requested:{" "}
                        {new Date(req.createdAt).toLocaleString("en-PK", {
                          timeZone: "Asia/Karachi",
                        })}
                      </p>
                      {req.reason && (
                        <p className="rounded-lg bg-zinc-50 px-3 py-1.5 text-xs text-zinc-700">
                          <strong>Reason:</strong> {req.reason}
                        </p>
                      )}
                    </div>

                    {req.status === "pending" && (
                      <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:flex-wrap sm:items-center">
                        {confirmDeleteId === req.id ? (
                          <>
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() =>
                                void handleRequestAction(
                                  "deletion",
                                  req.id,
                                  "approve"
                                )
                              }
                              className="rounded-xl bg-[#E4002B] px-3 py-2 text-center text-xs font-extrabold text-white hover:bg-[#C20024] disabled:opacity-50 sm:px-3.5"
                            >
                              {busyId === req.id
                                ? "Deleting..."
                                : "Yes, Delete"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-xl border border-zinc-200 px-3 py-2 text-center text-xs font-semibold text-zinc-600 hover:bg-zinc-50"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => setConfirmDeleteId(req.id)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E4002B] px-3 py-2 text-xs font-bold text-white hover:bg-[#C20024] disabled:opacity-50 sm:px-3.5"
                            >
                              <Trash2 className="h-3.5 w-3.5 shrink-0" />
                              <span>Delete</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() =>
                                void handleRequestAction(
                                  "deletion",
                                  req.id,
                                  "reject"
                                )
                              }
                              className="rounded-xl border border-zinc-200 px-3 py-2 text-center text-xs font-semibold text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 sm:px-3.5"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
          {activeTab === "banners" && (
            <div className="mt-5 sm:mt-6">
              <AdminBannersManager />
            </div>
          )}
          {activeTab === "settings" && (
            <section className="mx-auto mt-5 max-w-2xl space-y-4 sm:mt-6 sm:space-y-5">
              <div className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs sm:p-6">
                <div className="flex items-start justify-between gap-3 sm:gap-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <h2 className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-zinc-900 sm:text-base">
                      <Gift className="h-5 w-5 shrink-0 text-[#E4002B]" />
                      <span>Referral Program System</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          referralEnabled
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        {referralEnabled ? "ACTIVE" : "OFF"}
                      </span>
                    </h2>
                    <p className="text-xs leading-relaxed text-zinc-600">
                      When <strong>ON</strong>, new customers can enter a
                      friend&apos;s referral code during Signup / Password Setup
                      to unlock Rs. 150 OFF, and customers can share their code
                      from the Referral &amp; Profile pages. When{" "}
                      <strong>OFF</strong>, referral inputs, banners, and
                      auto-rewards are hidden and paused everywhere.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={referralEnabled}
                    aria-label="Toggle Referral Program System"
                    disabled={savingSettings}
                    onClick={() => void handleToggleReferralSystem()}
                    className={`relative mt-1 inline-flex h-7 w-13 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                      referralEnabled ? "bg-emerald-600" : "bg-zinc-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                        referralEnabled ? "translate-x-7" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {settingsNotice && (
                  <p className="mt-4 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{settingsNotice}</span>
                  </p>
                )}
              </div>

              {/* Real-Time 24-Hour Location-Aware Craving Notification Engine */}
              <div className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs sm:p-6">
                <div className="flex items-start justify-between gap-3 sm:gap-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h2 className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-zinc-900 sm:text-base">
                      <Bell className="h-5 w-5 shrink-0 text-[#E4002B]" />
                      <span>24h Real-Time Craving Notification Engine</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          engagementEngineEnabled
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        {engagementEngineEnabled ? "ACTIVE" : "PAUSED"}
                      </span>
                    </h2>
                    <p className="text-xs leading-relaxed text-zinc-600">
                      Automatically sends catchy, location-aware{" "}
                      <strong>&ldquo;Let&apos;s Order!&rdquo;</strong> nudges to
                      new customers with 0 orders and rotating{" "}
                      <strong>24-hour daily craving alerts</strong> whenever
                      restaurants in their area (Dhok Amb, Sohawa, Gujar Khan)
                      are <strong>OPEN</strong>. Runs automatically every day at
                      7:00 PM PKT + real-time when logged-in customers visit.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={engagementEngineEnabled}
                    aria-label="Toggle 24h Notification Engine"
                    disabled={savingSettings}
                    onClick={() =>
                      void handleToggleEngagementSetting(
                        "engagementEngineEnabled"
                      )
                    }
                    className={`relative mt-1 inline-flex h-7 w-13 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                      engagementEngineEnabled ? "bg-emerald-600" : "bg-zinc-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                        engagementEngineEnabled
                          ? "translate-x-7"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {/* Live Engine Stats */}
                {engagementStats && (
                  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="min-w-0 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                      <p className="truncate text-[11px] font-semibold text-zinc-500">
                        0-Order Signups
                      </p>
                      <p className="mt-0.5 text-lg font-extrabold text-[#E4002B]">
                        {engagementStats.noOrderCustomers}
                      </p>
                    </div>
                    <div className="min-w-0 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                      <p className="truncate text-[11px] font-semibold text-zinc-500">
                        Sent (Last 24h)
                      </p>
                      <p className="mt-0.5 text-lg font-extrabold text-emerald-700">
                        {engagementStats.sentLast24h}
                      </p>
                    </div>
                    <div className="min-w-0 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                      <p className="truncate text-[11px] font-semibold text-zinc-500">
                        Push Devices
                      </p>
                      <p className="mt-0.5 text-lg font-extrabold text-zinc-900">
                        {engagementStats.pushSubscribers}
                      </p>
                    </div>
                    <div className="min-w-0 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                      <p className="truncate text-[11px] font-semibold text-zinc-500">
                        Open Areas Now
                      </p>
                      <p className="mt-0.5 truncate text-xs font-extrabold text-zinc-900">
                        {engagementStats.openAreas.length > 0
                          ? engagementStats.openAreas
                              .map((a) => `${a.areaName} (${a.openCount})`)
                              .join(", ")
                          : "None open"}
                      </p>
                    </div>
                  </div>
                )}

                {/* WhatsApp Delivery Toggle */}
                <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2.5 sm:gap-4 sm:px-4 sm:py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-zinc-900">
                      Also Send on WhatsApp (1x / 24h Max)
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      Sends personalized craving reminder + direct order link on
                      customer&apos;s WhatsApp alongside In-App &amp; Web Push.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={engagementWhatsappEnabled}
                    aria-label="Toggle WhatsApp Craving Notifications"
                    disabled={savingSettings}
                    onClick={() =>
                      void handleToggleEngagementSetting(
                        "engagementWhatsappEnabled"
                      )
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                      engagementWhatsappEnabled
                        ? "bg-emerald-600"
                        : "bg-zinc-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        engagementWhatsappEnabled
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {/* Manual Run Button */}
                <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
                  <button
                    type="button"
                    disabled={runningEngine}
                    onClick={() => void handleRunEngagementEngineNow()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E4002B] px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#C20024] disabled:opacity-50 sm:w-auto"
                  >
                    <Bell className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {runningEngine
                        ? "Sending Notifications..."
                        : "Run Notification Engine Now"}
                    </span>
                  </button>

                  {engagementStats && !engagementStats.vapidConfigured && (
                    <span className="text-[11px] font-medium text-amber-700">
                      Tip: Add VAPID keys in Vercel env for background lockscreen
                      PWA Push (In-App + WhatsApp already active).
                    </span>
                  )}
                </div>

                {engineRunMessage && (
                  <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-zinc-800">
                    {engineRunMessage}
                  </p>
                )}
              </div>
            </section>
          )}

          {/* ALL ORDERS TAB */}
          {activeTab === "orders" && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50/70 px-4 py-3 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E4002B] text-sm font-extrabold text-white">
                    {orders.length}
                  </span>
                  <div>
                    <p className="text-xs font-extrabold text-zinc-900">
                      Today&apos;s Total Orders: {orders.length}
                    </p>
                    <p className="text-[11px] font-semibold text-zinc-600">
                      Today&apos;s Total Amount: Rs.{" "}
                      {orders
                        .reduce((sum, o) => sum + o.totalPkr, 0)
                        .toLocaleString()}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                  Live Auto-Refresh (5s)
                </span>
              </div>

              <div className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="search"
                    value={ordersQuery}
                    onChange={(e) => setOrdersQuery(e.target.value)}
                    placeholder="Search order # (CB-0001), shop, customer, phone, location..."
                    className="w-full rounded-xl border border-zinc-200 py-2 pr-3 pl-9 text-sm text-zinc-900 outline-none focus:border-[#E4002B]"
                  />
                </div>
                <select
                  value={ordersShopFilter}
                  onChange={(e) => setOrdersShopFilter(e.target.value)}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 outline-none focus:border-[#E4002B]"
                >
                  <option value="all">All Shops</option>
                  {restaurants.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <select
                  value={ordersStatusFilter}
                  onChange={(e) => setOrdersStatusFilter(e.target.value)}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 outline-none focus:border-[#E4002B]"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="accepted">Accepted</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="preparing">Preparing</option>
                  <option value="out_for_delivery">Out for Delivery</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              {(() => {
                const q = ordersQuery.trim().toLowerCase();
                const filteredOrders = orders.filter((o) => {
                  if (
                    ordersShopFilter !== "all" &&
                    o.restaurantId !== ordersShopFilter
                  ) {
                    return false;
                  }
                  if (
                    ordersStatusFilter !== "all" &&
                    o.status !== ordersStatusFilter
                  ) {
                    return false;
                  }
                  if (!q) return true;
                  return (
                    o.orderCode.toLowerCase().includes(q) ||
                    o.restaurantName.toLowerCase().includes(q) ||
                    o.customerName.toLowerCase().includes(q) ||
                    o.customerPhone.toLowerCase().includes(q) ||
                    o.deliveryAddress.toLowerCase().includes(q)
                  );
                });

                if (filteredOrders.length === 0) {
                  return (
                    <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
                      {ordersLoading
                        ? "Loading live orders..."
                        : "No orders found."}
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {filteredOrders.map((o) => {
                      const mapHref =
                        o.customerLat !== null && o.customerLng !== null
                          ? `https://www.google.com/maps?q=${o.customerLat},${o.customerLng}`
                          : o.deliveryAddress &&
                            o.deliveryAddress !== "Pickup / Takeaway"
                          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.deliveryAddress)}`
                          : null;

                      return (
                        <div
                          key={o.id}
                          className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-lg bg-[#E4002B] px-2.5 py-1 font-mono text-xs font-extrabold text-white">
                                #{o.orderCode}
                              </span>
                              <span className="text-sm font-extrabold text-zinc-900">
                                {o.restaurantName}
                                {o.areaName ? ` (${o.areaName})` : ""}
                              </span>
                              {o.distanceKm !== null && (
                                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-700">
                                  {o.distanceKm} km from shop
                                </span>
                              )}
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                                  o.status === "delivered"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : o.status === "cancelled"
                                    ? "bg-rose-100 text-rose-700"
                                    : o.status === "pending"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-blue-100 text-blue-700"
                                }`}
                              >
                                {o.status.replace(/_/g, " ")}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {o.status === "pending" && (
                                <button
                                  type="button"
                                  disabled={updatingOrderId === o.id}
                                  onClick={() =>
                                    void handleAdminOrderStatus(o.id, "accepted")
                                  }
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                                >
                                  Accept Order
                                </button>
                              )}
                              <select
                                value={o.status}
                                disabled={updatingOrderId === o.id}
                                onChange={(e) =>
                                  void handleAdminOrderStatus(o.id, e.target.value)
                                }
                                aria-label="Change order status"
                                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-bold text-zinc-800 outline-none focus:border-[#E4002B] disabled:opacity-60"
                              >
                                <option value="pending">Pending</option>
                                <option value="accepted">Accepted</option>
                                <option value="preparing">Preparing</option>
                                <option value="out_for_delivery">
                                  Out for Delivery
                                </option>
                                <option value="delivered">Delivered</option>
                                <option value="cancelled">Cancelled</option>
                              </select>
                              <div className="text-right">
                                <span className="text-base font-extrabold text-zinc-900">
                                  Rs. {o.totalPkr.toLocaleString()}
                                </span>
                                <p className="text-[11px] font-medium text-zinc-500">
                                  {new Date(o.createdAt).toLocaleString("en-PK", {
                                    dateStyle: "medium",
                                    timeStyle: "short",
                                    timeZone: "Asia/Karachi",
                                  })}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 grid gap-3 md:grid-cols-2">
                            <div className="space-y-1.5 rounded-xl bg-zinc-50 p-3 text-xs">
                              <p className="font-bold text-zinc-900">
                                {o.customerName} •{" "}
                                <a
                                  href={`tel:${o.customerPhone}`}
                                  className="text-[#E4002B] hover:underline"
                                >
                                  {o.customerPhone}
                                </a>
                              </p>
                              <div className="flex items-start gap-1.5 text-zinc-700">
                                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E4002B]" />
                                <div>
                                  <p className="font-medium leading-snug">
                                    {o.deliveryAddress}
                                  </p>
                                  {mapHref && (
                                    <a
                                      href={mapHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="mt-1 inline-flex items-center gap-1 font-bold text-[#E4002B] hover:underline"
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                      Open Location in Google Maps
                                    </a>
                                  )}
                                </div>
                              </div>
                              {o.notes && (
                                <p className="text-[11px] font-medium text-amber-800">
                                  Note: {o.notes}
                                </p>
                              )}
                            </div>

                            <div className="rounded-xl bg-zinc-50 p-3 text-xs">
                              <ul className="space-y-1">
                                {o.items.map((it, idx) => (
                                  <li
                                    key={idx}
                                    className="flex items-center justify-between gap-2 text-zinc-700"
                                  >
                                    <span>
                                      <strong className="text-zinc-900">
                                        {it.quantity}×
                                      </strong>{" "}
                                      {it.itemName}
                                    </span>
                                    <span className="font-semibold text-zinc-900">
                                      Rs. {it.lineTotalPkr.toLocaleString()}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </section>
          )}
        </main>
      </div>

      {/* Tax Responsibility Compliance Report Modal */}
      {taxReportModal && (
        <TaxComplianceReportModal
          record={taxReportModal}
          onClose={() => setTaxReportModal(null)}
        />
      )}

      {/* Selected User Full Activity Timeline Modal */}
      {selectedActivityUser && (
        <AdminUserActivityModal
          userId={selectedActivityUser.id}
          userName={selectedActivityUser.name}
          onClose={() => setSelectedActivityUser(null)}
          onBlockChanged={() => void handleRefresh()}
        />
      )}

      {/* Mobile Bottom Navigation Bar for Super Admin */}
      <nav
        aria-label="Super Admin quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-zinc-200 bg-white/95 px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur-md lg:hidden"
      >
        <button
          type="button"
          onClick={() => setActiveTab("verification")}
          className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[5px] py-1 text-[10px] font-bold transition ${
            activeTab === "verification"
              ? "text-[#E4002B]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>Verify</span>
          {pendingRestaurantsCount > 0 && (
            <span className="absolute top-0.5 right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E4002B] px-1 text-[9px] font-extrabold text-white">
              {pendingRestaurantsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("restaurants")}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-[5px] py-1 text-[10px] font-bold transition ${
            activeTab === "restaurants"
              ? "text-[#E4002B]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <Store className="h-4 w-4" />
          <span>Shops</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("users")}
          className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[5px] py-1 text-[10px] font-bold transition ${
            activeTab === "users"
              ? "text-[#E4002B]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Users</span>
          {onlineUsersCount > 0 && (
            <span className="absolute top-0.5 right-2.5 h-2 w-2 rounded-full bg-emerald-500" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("banners")}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-[5px] py-1 text-[10px] font-bold transition ${
            activeTab === "banners"
              ? "text-[#E4002B]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <Sparkles className="h-4 w-4" />
          <span>Banners</span>
        </button>

        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[5px] py-1 text-[10px] font-bold transition ${
            activeTab === "subscriptions" ||
            activeTab === "promotions" ||
            activeTab === "deletions" ||
            activeTab === "settings"
              ? "text-[#E4002B]"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
          {pendingDeletionsCount > 0 && (
            <span className="absolute top-0.5 right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E4002B] px-1 text-[9px] font-extrabold text-white">
              {pendingDeletionsCount}
            </span>
          )}
        </button>
      </nav>
    </div>
  );
}
