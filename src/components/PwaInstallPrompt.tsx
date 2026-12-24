"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

const DISMISS_KEY = "khaofox_pwa_install_dismissed_until";
const DISMISS_TTL_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    nav.standalone === true
  );
}

function isIosDevice(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) &&
    !(window as unknown as { MSStream?: unknown }).MSStream
  );
}

function isDismissedRecently(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const until = Number(raw);
    return Number.isFinite(until) && Date.now() < until;
  } catch {
    return false;
  }
}

export function triggerInstallAppPrompt() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("khaofox:open-install"));
}

export function FooterInstallAppButton() {
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setInstalled(isStandaloneMode());
    });
    const onInstalled = () => setInstalled(true);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      active = false;
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) {
    return (
      <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>Chaskbox App Installed</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={triggerInstallAppPrompt}
      className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-gradient-to-r from-[#E4002B] to-[#C20024] px-3.5 py-2.5 text-left text-white shadow-sm transition hover:brightness-105 active:scale-[0.99] sm:w-auto sm:min-w-[230px]"
    >
      <span className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-0.5 shadow-2xs">
          <Image
            src="/icons/chaskbox-app-192.png"
            alt="Chaskbox App"
            width={36}
            height={36}
            className="h-full w-full object-contain"
          />
        </span>
        <span>
          <span className="block text-xs font-extrabold leading-tight">
            Install Chaskbox App
          </span>
          <span className="mt-0.5 block text-[10px] font-medium text-rose-100">
            1-tap mobile &amp; desktop app
          </span>
        </span>
      </span>
      <Download className="h-4 w-4 shrink-0 text-white" />
    </button>
  );
}

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [showManualGuide, setShowManualGuide] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register lightweight Service Worker so Chrome/Edge enable native install prompt
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          // Ignore registration errors in restricted contexts
        });
    }

    if (isStandaloneMode()) {
      return;
    }

    let latestPrompt: BeforeInstallPromptEvent | null = null;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      latestPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
      if (!isDismissedRecently()) {
        setVisible(true);
      }
    };

    const handleAppInstalled = () => {
      latestPrompt = null;
      setDeferredPrompt(null);
      setVisible(false);
      setShowIosGuide(false);
      setShowManualGuide(false);
    };

    const handleManualOpen = async () => {
      if (isStandaloneMode()) return;
      if (latestPrompt) {
        setInstalling(true);
        try {
          await latestPrompt.prompt();
          const choice = await latestPrompt.userChoice;
          if (choice.outcome === "accepted") {
            latestPrompt = null;
            setDeferredPrompt(null);
            setVisible(false);
          }
        } catch {
          setShowManualGuide(true);
          setVisible(true);
        } finally {
          setInstalling(false);
        }
        return;
      }

      if (isIosDevice()) {
        setShowIosGuide(true);
        setShowManualGuide(false);
      } else {
        setShowManualGuide(true);
      }
      setVisible(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    window.addEventListener("khaofox:open-install", handleManualOpen);

    // iOS Safari does not fire beforeinstallprompt; show clean Add-to-Home-Screen guide
    let iosTimer: number | undefined;
    if (isIosDevice() && !isDismissedRecently()) {
      iosTimer = window.setTimeout(() => {
        setShowIosGuide(true);
        setVisible(true);
      }, 1500);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener("khaofox:open-install", handleManualOpen);
      if (iosTimer) window.clearTimeout(iosTimer);
    };
  }, []);

  function handleDismiss() {
    setVisible(false);
    setShowManualGuide(false);
    try {
      window.localStorage.setItem(
        DISMISS_KEY,
        String(Date.now() + DISMISS_TTL_MS)
      );
    } catch {
      // Ignore storage errors
    }
  }

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setVisible(false);
        setDeferredPrompt(null);
      } else {
        handleDismiss();
      }
    } catch {
      handleDismiss();
    } finally {
      setInstalling(false);
    }
  }

  if (!visible || (!deferredPrompt && !showIosGuide && !showManualGuide)) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-label="Install Chaskbox App"
      className="fixed right-3 bottom-4 left-3 z-50 mx-auto max-w-md sm:right-5 sm:bottom-5 sm:left-auto"
    >
      <div className="overflow-hidden rounded-2xl border border-rose-200/80 bg-white p-4 shadow-[0_14px_40px_rgba(15,23,42,0.18)]">
        <div className="flex items-start gap-3">
          {/* App Icon */}
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl shadow-sm">
            <Image
              src="/icons/chaskbox-app-192.png"
              alt="Chaskbox App Icon"
              width={56}
              height={56}
              className="h-full w-full object-contain"
            />
          </div>

          {/* Copy */}
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-extrabold text-zinc-900">
                  Install Chaskbox App
                </p>
                <p className="mt-0.5 text-xs leading-snug text-zinc-500">
                  Order faster like a mobile app with 1-tap home screen access.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Close install popup"
                className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {deferredPrompt ? (
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  disabled={installing}
                  onClick={() => void handleInstallClick()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E4002B] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#C20024] disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{installing ? "Installing..." : "Install App"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-50"
                >
                  Not now
                </button>
              </div>
            ) : showIosGuide ? (
              <div className="mt-3 space-y-1.5 rounded-xl bg-rose-50/70 px-3 py-2 text-[11px] font-medium text-zinc-700">
                <p className="flex items-center gap-1.5">
                  <Share className="h-3.5 w-3.5 shrink-0 text-[#E4002B]" />
                  <span>
                    1. Tap the <strong>Share</strong> icon in Safari
                  </span>
                </p>
                <p className="flex items-center gap-1.5">
                  <PlusSquare className="h-3.5 w-3.5 shrink-0 text-[#E4002B]" />
                  <span>
                    2. Tap <strong>Add to Home Screen</strong>
                  </span>
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-1.5 rounded-xl bg-rose-50/70 px-3 py-2 text-[11px] font-medium text-zinc-700">
                <p className="flex items-center gap-1.5">
                  <MoreVertical className="h-3.5 w-3.5 shrink-0 text-[#E4002B]" />
                  <span>
                    1. Open browser menu (<strong>⋮</strong>) in Chrome / Edge
                  </span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#E4002B]" />
                  <span>
                    2. Tap <strong>Install app</strong> or{" "}
                    <strong>Add to Home screen</strong>
                  </span>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
