"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect } from "react";

const VISITOR_STORAGE_KEY = "khaofox_visitor_id";

function getOrCreateVisitorId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.sessionStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && existing.length >= 12) return existing;
    const rand =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID().replace(/-/g, "")
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    window.sessionStorage.setItem(VISITOR_STORAGE_KEY, rand);
    return rand;
  } catch {
    return `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function PresenceHeartbeat() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Do not count internal Super Admin or Partner Dashboard sessions as public site visitors
    if (pathname.startsWith("/admin") || pathname.startsWith("/partner")) {
      return;
    }

    const visitorId = getOrCreateVisitorId();
    if (!visitorId) return;

    const sendHeartbeat = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/presence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visitorId, path: pathname || "/" }),
          keepalive: true,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { blocked?: boolean };
        if (data.blocked) {
          window.dispatchEvent(new CustomEvent("khaofox:user-blocked"));
        }
      } catch {
        // Ignore transient network errors
      }
    };

    // Defer first heartbeat slightly so it never competes with critical initial page assets
    const initialTimer = window.setTimeout(() => {
      void sendHeartbeat();
    }, 3_000);

    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        void sendHeartbeat();
      }
    };
    document.addEventListener("visibilitychange", handleVisible);
    window.addEventListener("focus", handleVisible);

    const timer = window.setInterval(() => {
      void sendHeartbeat();
    }, 25_000);

    return () => {
      window.clearTimeout(initialTimer);
      document.removeEventListener("visibilitychange", handleVisible);
      window.removeEventListener("focus", handleVisible);
      window.clearInterval(timer);
    };
  }, [pathname]);

  return null;
}

export function SitePresenceTracker() {
  return (
    <Suspense fallback={null}>
      <PresenceHeartbeat />
    </Suspense>
  );
}
