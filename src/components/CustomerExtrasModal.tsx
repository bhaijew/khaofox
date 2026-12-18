"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  BellRing,
  Check,
  Copy,
  Gift,
  Home,
  LocateFixed,
  MapPin,
  Plus,
  Share2,
  Trash2,
} from "lucide-react";
import type { SavedCustomerAddress } from "@/app/api/customer/addresses/route";
import type { CustomerReferralInfo } from "@/app/api/customer/referral/route";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function OrderStatusPushButton({
  orderCode,
  customerPhone,
}: {
  orderCode: string;
  customerPhone: string;
}) {
  const [status, setStatus] = useState<
    "idle" | "enabling" | "enabled" | "denied" | "unsupported"
  >("idle");

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setStatus("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setStatus("denied");
    }
  }, []);

  async function handleEnablePush() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setStatus("unsupported");
      return;
    }
    setStatus("enabling");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setStatus("denied");
        return;
      }

      // Try Web Push subscription via Service Worker if VAPID key is configured
      if ("serviceWorker" in navigator && "PushManager" in window) {
        const keyRes = await fetch("/api/push/subscribe", { cache: "no-store" });
        const keyData = (await keyRes.json()) as { publicKey?: string | null };
        if (keyData.publicKey) {
          const reg = await navigator.serviceWorker.ready;
          const existing = await reg.pushManager.getSubscription();
          const sub =
            existing ||
            (await reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
            }));
          await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderCode,
              customerPhone,
              subscription: sub.toJSON(),
            }),
          });
        }
      }
      setStatus("enabled");
    } catch {
      setStatus("enabled"); // Local browser notifications still work when page is open
    }
  }

  if (status === "unsupported") return null;

  return (
    <button
      type="button"
      disabled={status === "enabling" || status === "enabled"}
      onClick={() => void handleEnablePush()}
      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
        status === "enabled"
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : status === "denied"
          ? "border-zinc-200 bg-zinc-50 text-zinc-500"
          : "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
      }`}
    >
      {status === "enabled" ? (
        <>
          <BellRing className="h-3.5 w-3.5 text-emerald-600" />
          <span>Live Status Alerts Enabled</span>
        </>
      ) : status === "denied" ? (
        <>
          <Bell className="h-3.5 w-3.5" />
          <span>Notifications Blocked in Browser</span>
        </>
      ) : (
        <>
          <Bell className="h-3.5 w-3.5 text-[#E11D48]" />
          <span>
            {status === "enabling"
              ? "Enabling Alerts..."
              : "Enable Live Order Push Notifications"}
          </span>
        </>
      )}
    </button>
  );
}

export function CustomerAddressesPanel() {
  const [addresses, setAddresses] = useState<SavedCustomerAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState("Home");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/customer/addresses", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { addresses?: SavedCustomerAddress[] } | null) => {
        if (active && d?.addresses) setAddresses(d.addresses);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function handleGpsPin() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        try {
          const res = await fetch(
            `/api/geocode/reverse?lat=${encodeURIComponent(
              pos.coords.latitude
            )}&lng=${encodeURIComponent(pos.coords.longitude)}`,
            { cache: "no-store" }
          );
          if (res.ok) {
            const g = (await res.json()) as { address?: string };
            if (g.address) setAddress(g.address);
          }
        } finally {
          setLocating(false);
        }
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/customer/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label,
          address,
          latitude: lat,
          longitude: lng,
          isDefault: addresses.length === 0,
        }),
      });
      const data = (await res.json()) as {
        address?: SavedCustomerAddress;
        error?: string;
      };
      if (!res.ok || !data.address) {
        setError(data.error ?? "Could not save address.");
        return;
      }
      setAddresses((prev) => [data.address!, ...prev]);
      setAddress("");
      setLat(null);
      setLng(null);
    } catch {
      setError("Network error while saving address.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(
      `/api/customer/addresses?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    }
  }

  return (
    <div className="space-y-3">
      <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-900">
        <Home className="h-3.5 w-3.5 text-[#E11D48]" />
        <span>Saved Delivery Addresses (Home / Office / Village)</span>
      </h4>

      {loading ? (
        <p className="text-xs text-zinc-500">Loading saved addresses...</p>
      ) : (
        addresses.length > 0 && (
          <div className="space-y-1.5">
            {addresses.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-2.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 font-extrabold text-zinc-900">
                    <MapPin className="h-3 w-3 text-[#E11D48]" />
                    {item.label}
                    {item.isDefault && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                        Default
                      </span>
                    )}
                  </span>
                  <p className="mt-0.5 text-[11px] text-zinc-600">{item.address}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  aria-label="Delete address"
                  className="shrink-0 rounded-lg p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )
      )}

      <form onSubmit={handleSave} className="space-y-2 rounded-xl border border-zinc-200 p-3">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex gap-1">
            {["Home", "Office", "Village"].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setLabel(preset)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                  label === preset
                    ? "bg-[#E11D48] text-white"
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleGpsPin}
            disabled={locating}
            className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-[#E11D48] hover:bg-rose-100"
          >
            <LocateFixed className={`h-3 w-3 ${locating ? "animate-spin" : ""}`} />
            <span>{locating ? "Pinning..." : "Use Live GPS"}</span>
          </button>
        </div>

        <input
          type="text"
          required
          minLength={5}
          maxLength={400}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="House / Street / Village / Landmark..."
          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs outline-none focus:border-[#E11D48]"
        />
        {error && <p className="text-[11px] font-semibold text-rose-600">{error}</p>}
        <button
          type="submit"
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-zinc-900 py-1.5 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{saving ? "Saving..." : `Save ${label} Address`}</span>
        </button>
      </form>
    </div>
  );
}

export function CustomerReferralPanel({
  initialFriendCode = "",
}: {
  initialFriendCode?: string;
} = {}) {
  const [info, setInfo] = useState<CustomerReferralInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [friendCode, setFriendCode] = useState(initialFriendCode);
  const [applying, setApplying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/customer/referral", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { referral?: CustomerReferralInfo } | null) => {
        if (active && d?.referral) setInfo(d.referral);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function handleCopy(code: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  function handleWhatsAppShare(code: string) {
    const shareUrl = `https://khaofox.vercel.app/referral?code=${encodeURIComponent(
      code
    )}`;
    const text = encodeURIComponent(
      `Order fresh food on Khaofox! Use my referral code *${code}* to unlock Rs. 150 OFF your order: ${shareUrl}`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  }

  async function handleApplyFriendCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setApplying(true);
    try {
      const res = await fetch("/api/customer/referral", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: friendCode }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        welcomeCoupon?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not apply referral code.");
        return;
      }
      setNotice(data.message ?? "Referral code applied!");
      setFriendCode("");
      setInfo((prev) =>
        prev
          ? {
              ...prev,
              hasAppliedReferral: true,
              myWelcomeCoupon: data.welcomeCoupon ?? prev.myWelcomeCoupon,
            }
          : prev
      );
    } catch {
      setError("Network error.");
    } finally {
      setApplying(false);
    }
  }

  if (loading) {
    return <p className="text-xs text-zinc-500">Loading referral rewards...</p>;
  }
  if (!info) return null;

  return (
    <div className="space-y-3 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 via-white to-rose-50/70 p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-900">
            <Gift className="h-4 w-4 text-[#E11D48]" />
            <span>Invite Friends &amp; Earn Rs. {info.rewardPkr} OFF</span>
          </h4>
          <p className="mt-0.5 text-[11px] text-zinc-600">
            Share your code — when your friend orders, you BOTH get a Rs.{" "}
            {info.rewardPkr} discount coupon!
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
          {info.totalInvited} Invited
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#E11D48] bg-white px-3 py-2">
        <span className="font-mono text-sm font-extrabold tracking-wider text-[#E11D48]">
          {info.referralCode}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleCopy(info.referralCode)}
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-bold text-zinc-800 hover:bg-zinc-200"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            type="button"
            onClick={() => handleWhatsAppShare(info.referralCode)}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
          >
            <Share2 className="h-3 w-3" />
            <span>WhatsApp</span>
          </button>
        </div>
      </div>

      {info.myWelcomeCoupon && (
        <div className="rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800">
          Your Rs. {info.rewardPkr} Welcome Promo Code:{" "}
          <span className="font-mono underline">{info.myWelcomeCoupon}</span> (apply at checkout!)
        </div>
      )}

      {info.earnedCoupons.length > 0 && (
        <div className="space-y-1">
          <p className="text-[11px] font-bold text-zinc-700">
            Your Earned Referral Coupons:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {info.earnedCoupons.map((c) => (
              <span
                key={c.code}
                className="rounded-lg bg-rose-100 px-2.5 py-1 font-mono text-[11px] font-extrabold text-[#E11D48]"
              >
                {c.code} (Rs. {c.rewardPkr} OFF)
              </span>
            ))}
          </div>
        </div>
      )}

      {!info.hasAppliedReferral && (
        <form onSubmit={handleApplyFriendCode} className="flex gap-1.5 pt-1">
          <input
            type="text"
            value={friendCode}
            onChange={(e) => setFriendCode(e.target.value.toUpperCase())}
            placeholder="Have a friend's code? (e.g. KF-A1B2C3)"
            className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs uppercase outline-none focus:border-[#E11D48]"
          />
          <button
            type="submit"
            disabled={applying || friendCode.trim().length < 4}
            className="shrink-0 rounded-xl bg-[#E11D48] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#BE123C] disabled:opacity-50"
          >
            {applying ? "..." : "Apply"}
          </button>
        </form>
      )}
      {notice && (
        <p className="text-[11px] font-bold text-emerald-700">{notice}</p>
      )}
      {error && <p className="text-[11px] font-semibold text-rose-600">{error}</p>}
    </div>
  );
}
