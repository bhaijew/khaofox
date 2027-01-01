"use client";

import { useEffect, useState } from "react";
import { Eye, Lock, X } from "lucide-react";

const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;
const UNLOCK_STORAGE_KEY = "khaofox_launch_preview_unlocked_v1";
const PREVIEW_PASSWORD = "hal123";

function getTargetLaunchMs(): number {
  const envTarget = process.env.NEXT_PUBLIC_LAUNCH_AT;
  if (envTarget) {
    const parsed = Date.parse(envTarget);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }

  const nowMs = Date.now();
  const pktNow = new Date(nowMs + PKT_OFFSET_MS);
  const year = pktNow.getUTCFullYear();
  const month = pktNow.getUTCMonth();
  const day = pktNow.getUTCDate();

  let targetMs = Date.UTC(year, month, day, 11, 0, 0, 0) - PKT_OFFSET_MS;
  if (nowMs >= targetMs) {
    targetMs = Date.UTC(year, month, day + 1, 11, 0, 0, 0) - PKT_OFFSET_MS;
  }
  return targetMs;
}

function formatParts(remainingMs: number) {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    hours: String(hours).padStart(2, "0"),
    minutes: String(minutes).padStart(2, "0"),
    seconds: String(seconds).padStart(2, "0"),
  };
}

export function LaunchCountdownOverlay() {
  const [mounted, setMounted] = useState(false);
  const [isBypassedRoute, setIsBypassedRoute] = useState(false);
  const [targetMs, setTargetMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);
  const [previewUnlocked, setPreviewUnlocked] = useState(false);
  const [showPasswordBox, setShowPasswordBox] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    setMounted(true);
    const currentPath = window.location.pathname;
    if (
      currentPath.startsWith("/admin") ||
      currentPath.startsWith("/partner")
    ) {
      setIsBypassedRoute(true);
    }
    try {
      if (localStorage.getItem(UNLOCK_STORAGE_KEY) === "1") {
        setPreviewUnlocked(true);
      }
    } catch {
      // Ignore storage errors in private browsing
    }

    const computedTarget = getTargetLaunchMs();
    setTargetMs(computedTarget);
    setNowMs(Date.now());

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);

    return () => window.clearInterval(timer);
  }, []);

  const remainingMs = targetMs !== null ? targetMs - nowMs : 1;
  const isLaunched = targetMs !== null && remainingMs <= 0;
  const shouldHide =
    !mounted || isBypassedRoute || previewUnlocked || isLaunched;

  useEffect(() => {
    if (shouldHide) {
      document.body.style.overflow = "";
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [shouldHide]);

  if (shouldHide) {
    return null;
  }

  const { hours, minutes, seconds } = formatParts(remainingMs);

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput.trim() === PREVIEW_PASSWORD) {
      setPreviewUnlocked(true);
      setPasswordError("");
      try {
        localStorage.setItem(UNLOCK_STORAGE_KEY, "1");
      } catch {
        // Ignore storage errors
      }
    } else {
      setPasswordError("Wrong password");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center px-4 py-12 bg-slate-950/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Khaofox Launching at 11:00 AM"
    >
      {/* Centered Launch Countdown Card — leaves top & bottom of site visible behind */}
      <div className="w-full max-w-md rounded-3xl border border-white/25 bg-white/95 p-6 sm:p-8 text-center shadow-[0_24px_80px_rgba(0,0,0,0.45)] backdrop-blur-md">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E4002B] shadow-md shadow-[#E4002B]/30 overflow-hidden">
          <img
            src="/icons/khaofox-app-192.png"
            alt="Khaofox"
            className="h-12 w-12 object-contain"
          />
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#E4002B] border border-rose-200">
          <span className="h-2 w-2 rounded-full bg-[#E4002B] animate-pulse" />
          Grand Launch Today
        </span>

        <h1 className="mt-3 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
          Launching at 11:00 AM
        </h1>
        <p className="mt-1 text-xs sm:text-sm font-medium text-slate-600">
          Sohawa • Gujar Khan • Dhok Amb
        </p>

        {/* Real-time Countdown Timer */}
        <div className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="rounded-2xl bg-slate-900 px-2 py-3 text-white shadow-inner">
            <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight">
              {hours}
            </div>
            <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-slate-300">
              Hours
            </div>
          </div>
          <div className="rounded-2xl bg-slate-900 px-2 py-3 text-white shadow-inner">
            <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight">
              {minutes}
            </div>
            <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-slate-300">
              Minutes
            </div>
          </div>
          <div className="rounded-2xl bg-[#E4002B] px-2 py-3 text-white shadow-md shadow-[#E4002B]/25">
            <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight">
              {seconds}
            </div>
            <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-rose-100">
              Seconds
            </div>
          </div>
        </div>

        <p className="mt-4 text-xs text-slate-500">
          Website will automatically go live at{" "}
          <span className="font-semibold text-slate-800">11:00 AM PKT</span>.
        </p>
      </div>

      {/* Small Transparent "See" Preview Button + Password Popover */}
      <div className="fixed bottom-4 right-4 z-[10000] flex flex-col items-end gap-2">
        {showPasswordBox && (
          <form
            onSubmit={handleUnlockSubmit}
            className="w-60 rounded-2xl border border-white/25 bg-slate-900/80 p-3 text-white shadow-xl backdrop-blur-md"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-white/90">
                <Lock className="h-3.5 w-3.5" />
                Owner Preview
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowPasswordBox(false);
                  setPasswordError("");
                }}
                className="rounded-full p-0.5 text-white/60 hover:text-white"
                aria-label="Close"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex gap-1.5">
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  if (passwordError) setPasswordError("");
                }}
                placeholder="Password"
                autoFocus
                className="w-full rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-base sm:text-xs text-white placeholder:text-white/50 focus:border-white/50 focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-[#E4002B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#c80025] transition"
              >
                Go
              </button>
            </div>
            {passwordError && (
              <p className="mt-1.5 text-[11px] font-medium text-rose-300">
                {passwordError}
              </p>
            )}
          </form>
        )}

        <button
          type="button"
          onClick={() => setShowPasswordBox((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1.5 text-xs font-medium text-white/85 backdrop-blur-md transition hover:bg-white/25 hover:text-white"
        >
          <Eye className="h-3.5 w-3.5" />
          See
        </button>
      </div>
    </div>
  );
}
