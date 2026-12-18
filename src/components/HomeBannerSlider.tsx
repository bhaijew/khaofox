"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import type { HomeBanner } from "@/lib/restaurants";

interface HomeBannerSliderProps {
  banners: HomeBanner[];
  selectedArea: string;
  onReferralClick?: () => void;
}

const GRADIENT_MAP: Record<string, string> = {
  crimson: "from-[#E11D48] via-[#BE123C] to-[#881337]",
  amber: "from-amber-500 via-orange-500 to-rose-600",
  emerald: "from-emerald-600 via-teal-600 to-emerald-800",
  indigo: "from-indigo-600 via-violet-600 to-purple-800",
  dark: "from-zinc-900 via-zinc-800 to-zinc-950",
};

export function HomeBannerSlider({
  banners,
  selectedArea,
  onReferralClick,
}: HomeBannerSliderProps) {
  const visible = useMemo(
    () =>
      banners.filter(
        (b) =>
          !b.areaSlug ||
          selectedArea === "all" ||
          b.areaSlug.toLowerCase() === selectedArea.toLowerCase()
      ),
    [banners, selectedArea]
  );

  const [index, setIndex] = useState(0);
  const safeIndex = visible.length > 0 ? index % visible.length : 0;

  useEffect(() => {
    if (visible.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % visible.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [visible.length]);

  if (visible.length === 0) return null;

  const current = visible[safeIndex];
  const gradient = GRADIENT_MAP[current.bgGradient] ?? GRADIENT_MAP.crimson;
  const isReferralBanner =
    current.badgeText?.toLowerCase().includes("refer") ||
    current.title.toLowerCase().includes("invite") ||
    current.ctaText.toLowerCase().includes("code");

  return (
    <section className="mx-auto max-w-6xl px-4 pt-4">
      <div
        className={`relative overflow-hidden rounded-2xl bg-gradient-to-r ${gradient} p-4 text-white shadow-md sm:rounded-3xl sm:px-7 sm:py-5`}
      >
        <div className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 left-1/3 h-32 w-32 rounded-full bg-amber-300/15 blur-2xl" />

        <div className="relative z-10 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            {current.badgeText && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider uppercase backdrop-blur-xs">
                <Sparkles className="h-3 w-3" />
                {current.badgeText}
              </span>
            )}
            <h2 className="mt-1.5 text-base font-extrabold leading-snug sm:text-xl">
              {current.title}
            </h2>
            {current.subtitle && (
              <p className="mt-1 max-w-2xl text-xs text-white/90 sm:text-sm">
                {current.subtitle}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isReferralBanner && onReferralClick ? (
              <button
                type="button"
                onClick={onReferralClick}
                className="rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-zinc-900 shadow-xs transition hover:bg-zinc-100"
              >
                {current.ctaText || "Get My Code"} →
              </button>
            ) : (
              <a
                href={current.ctaHref || "#restaurants-list"}
                className="rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-zinc-900 shadow-xs transition hover:bg-zinc-100"
              >
                {current.ctaText || "Order Now"} →
              </a>
            )}

            {visible.length > 1 && (
              <div className="hidden items-center gap-1 sm:flex">
                <button
                  type="button"
                  aria-label="Previous banner"
                  onClick={() =>
                    setIndex((prev) => (prev - 1 + visible.length) % visible.length)
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next banner"
                  onClick={() => setIndex((prev) => (prev + 1) % visible.length)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {visible.length > 1 && (
          <div className="relative z-10 mt-3 flex items-center gap-1.5">
            {visible.map((b, i) => (
              <button
                key={b.id}
                type="button"
                aria-label={`Banner ${i + 1}`}
                onClick={() => setIndex(i)}
                className={`h-1.5 rounded-full transition-all ${
                  i === safeIndex ? "w-6 bg-white" : "w-1.5 bg-white/45"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
