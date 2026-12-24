"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

function OfflineGuardInner() {
  const pathname = usePathname();
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const updateStatus = () => {
      setIsOffline(!window.navigator.onLine);
    };
    updateStatus();

    // Warm the landing page into the Service Worker cache once online & ready
    if (
      pathname === "/" &&
      window.navigator.onLine &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker.ready
        .then((reg) => {
          reg.active?.postMessage({ type: "WARM_HOME" });
        })
        .catch(() => undefined);
    }

    // Intercept client-side clicks to OTHER pages while offline and immediately show
    // our branded Chaskbox No Internet Connection screen (/offline.html)
    const handleOfflineLinkClick = (e: MouseEvent) => {
      if (window.navigator.onLine) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.origin);
        if (dest.origin !== window.location.origin) return;
        // Landing page ("/") stays accessible offline; any OTHER route shows No Internet page
        if (dest.pathname !== "/" && dest.pathname !== "/offline.html") {
          e.preventDefault();
          e.stopPropagation();
          const fullTarget = `${dest.pathname}${dest.search}`;
          window.location.href = `/offline.html?from=${encodeURIComponent(fullTarget)}`;
        }
      } catch {
        // Ignore malformed URLs
      }
    };

    window.addEventListener("online", updateStatus);
    window.addEventListener("offline", updateStatus);
    document.addEventListener("click", handleOfflineLinkClick, true);

    return () => {
      window.removeEventListener("online", updateStatus);
      window.removeEventListener("offline", updateStatus);
      document.removeEventListener("click", handleOfflineLinkClick, true);
    };
  }, [pathname]);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-zinc-900 px-3 py-2 text-center text-xs font-semibold text-white"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
      <span>
        You&apos;re offline — Showing saved homepage. Connect to internet to
        browse restaurants &amp; order.
      </span>
    </div>
  );
}

export function OfflineGuard() {
  return (
    <Suspense fallback={null}>
      <OfflineGuardInner />
    </Suspense>
  );
}
