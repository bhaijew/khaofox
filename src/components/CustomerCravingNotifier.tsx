"use client";

import { useEffect, useState } from "react";
import { Bell, BellRing, Flame, X } from "lucide-react";
import type { CustomerNotificationItem } from "@/app/api/customer/notifications/route";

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

interface CustomerCravingNotifierProps {
  isLoggedIn: boolean;
  selectedArea: string;
  onSelectArea?: (areaSlug: string) => void;
}

export function CustomerCravingNotifier({
  isLoggedIn,
  selectedArea,
  onSelectArea,
}: CustomerCravingNotifierProps) {
  const [activeNotif, setActiveNotif] =
    useState<CustomerNotificationItem | null>(null);
  const [pushState, setPushState] = useState<
    "idle" | "enabling" | "enabled" | "hidden"
  >("idle");

  useEffect(() => {
    if (!isLoggedIn) return;
    let active = true;

    const areaParam =
      selectedArea && selectedArea !== "all"
        ? `?area=${encodeURIComponent(selectedArea)}`
        : "";

    // Check push state quietly
    void Promise.resolve().then(() => {
      if (!active || typeof window === "undefined") return;
      if (!("Notification" in window)) {
        setPushState("hidden");
      } else if (Notification.permission === "granted") {
        setPushState("enabled");
      } else if (Notification.permission === "denied") {
        setPushState("hidden");
      }
    });

    // Defer 2.5s so critical page load finishes first, then run real-time engagement check
    const timer = window.setTimeout(() => {
      fetch(`/api/customer/notifications${areaParam}`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              notifications?: CustomerNotificationItem[];
              unreadCount?: number;
            } | null
          ) => {
            if (!active || !data?.notifications) return;
            const latestUnread = data.notifications.find((n) => !n.isRead);
            if (!latestUnread) return;
            setActiveNotif(latestUnread);

            // If user already granted browser notifications, also pop a real OS notification once per notification ID
            if (
              typeof window !== "undefined" &&
              "Notification" in window &&
              Notification.permission === "granted"
            ) {
              const seenKey = `khaofox_os_notif:${latestUnread.id}`;
              try {
                if (!window.localStorage.getItem(seenKey)) {
                  window.localStorage.setItem(seenKey, "1");
                  new Notification(latestUnread.title, {
                    body: latestUnread.body,
                    icon: "/icons/chaskbox-app-192.png",
                  });
                }
              } catch {
                // Ignore browser restrictions
              }
            }
          }
        )
        .catch(() => {});
    }, 2_500);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isLoggedIn, selectedArea]);

  async function markRead(id: string) {
    setActiveNotif(null);
    try {
      await fetch("/api/customer/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
    } catch {
      // Non-fatal
    }
  }

  async function handleEnablePush() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPushState("hidden");
      return;
    }
    setPushState("enabling");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushState("hidden");
        return;
      }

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
              areaSlug: selectedArea !== "all" ? selectedArea : undefined,
              subscription: sub.toJSON(),
            }),
          });
        }
      }

      setPushState("enabled");
    } catch {
      setPushState("idle");
    }
  }

  if (!isLoggedIn || !activeNotif) return null;

  return (
    <div className="mx-auto mt-3 max-w-6xl px-4">
      <div className="relative overflow-hidden rounded-[5px] border border-rose-200 bg-gradient-to-r from-rose-50 via-white to-amber-50 p-3.5 shadow-xs sm:px-5 sm:py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] bg-[#E4002B] text-white shadow-xs">
              {activeNotif.kind === "welcome_no_order" ? (
                <Flame className="h-4 w-4" />
              ) : (
                <BellRing className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-zinc-900 sm:text-sm">
                {activeNotif.title}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-600">
                {activeNotif.body}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (activeNotif.areaSlug && onSelectArea) {
                      onSelectArea(activeNotif.areaSlug);
                    }
                    void markRead(activeNotif.id);
                    document
                      .getElementById("restaurants-list")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="inline-flex items-center gap-1 rounded-[5px] bg-[#E4002B] px-3 py-1.5 text-xs font-extrabold text-white transition hover:bg-[#C20024]"
                >
                  <span>Let&apos;s Order →</span>
                </button>

                {pushState === "idle" || pushState === "enabling" ? (
                  <button
                    type="button"
                    disabled={pushState === "enabling"}
                    onClick={() => void handleEnablePush()}
                    className="inline-flex items-center gap-1 rounded-[5px] border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-700 transition hover:border-rose-200 hover:text-[#E4002B] disabled:opacity-50"
                  >
                    <Bell className="h-3.5 w-3.5 text-[#E4002B]" />
                    <span>
                      {pushState === "enabling"
                        ? "Enabling..."
                        : "Enable Live Alerts"}
                    </span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void markRead(activeNotif.id)}
            aria-label="Dismiss notification"
            className="shrink-0 rounded-[5px] p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
