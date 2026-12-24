"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import type { HomeBanner } from "@/lib/restaurants";

interface HomeBannerSliderProps {
  banners: HomeBanner[];
  selectedArea: string;
  referralEnabled?: boolean;
  onReferralClick?: () => void;
}

const OVERLAY_MAP: Record<string, string> = {
  crimson: "from-[#FF6A00]/92 via-[#C20024]/80 to-[#FF6A00]/45",
  amber: "from-zinc-950/88 via-amber-900/78 to-orange-700/45",
  emerald: "from-emerald-950/90 via-emerald-800/78 to-teal-700/45",
  indigo: "from-indigo-950/90 via-indigo-800/78 to-purple-700/45",
  dark: "from-zinc-950/92 via-zinc-900/80 to-zinc-800/45",
};

const FALLBACK_IMAGES = [
  "/categories/biryani.jpg",
  "/categories/pizza.jpg",
  "/categories/karahi.jpg",
  "/categories/bbq.jpg",
];

export function HomeBannerSlider({
  banners,
  selectedArea,
  referralEnabled = true,
  onReferralClick,
}: HomeBannerSliderProps) {
  const visible = useMemo(
    () =>
      banners.filter((b) => {
        const areaOk =
          !b.areaSlug ||
          selectedArea === "all" ||
          b.areaSlug.toLowerCase() === selectedArea.toLowerCase();
        if (!areaOk) return false;
        if (!referralEnabled) {
          const looksLikeReferral =
            b.badgeText?.toLowerCase().includes("refer") ||
            b.title.toLowerCase().includes("invite") ||
            b.ctaHref?.toLowerCase().includes("referral");
          if (looksLikeReferral) return false;
        }
        return true;
      }),
    [banners, selectedArea, referralEnabled]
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
  const overlay = OVERLAY_MAP[current.bgGradient] ?? OVERLAY_MAP.crimson;
  const bgImage =
    current.imageUrl || FALLBACK_IMAGES[safeIndex % FALLBACK_IMAGES.length];
  const isReferralBanner =
    current.badgeText?.toLowerCase().includes("refer") ||
    current.title.toLowerCase().includes("invite") ||
    current.ctaText.toLowerCase().includes("code");

  return (
    <section className="mx-auto max-w-6xl px-4 pt-4">
      {/* Locked uniform height across all slides + real food background image */}
      <div className="relative flex h-[176px] flex-col justify-between overflow-hidden rounded-2xl bg-zinc-900 p-4 text-white shadow-md sm:h-[196px] sm:rounded-3xl sm:px-7 sm:py-5">
        <Image
          src={bgImage}
          alt={current.title}
          fill
          unoptimized={Boolean(
            bgImage.startsWith("data:") || bgImage.startsWith("/api/media/")
          )}
          className="object-cover object-center transition-all duration-500"
        />
        <div
          className={`pointer-events-none absolute inset-0 bg-gradient-to-r ${overlay}`}
        />

        {/* Top + Middle Copy (clamped so every slide stays identical height) */}
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0 max-w-2xl flex-1">
            {current.badgeText && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider uppercase backdrop-blur-xs">
                <Sparkles className="h-3 w-3" />
                {current.badgeText}
              </span>
            )}
            <h2 className="mt-1.5 line-clamp-2 text-base font-extrabold leading-snug drop-shadow-xs sm:text-xl">
              {current.title}
            </h2>
            {current.subtitle && (
              <p className="mt-1 line-clamp-2 text-xs text-white/90 sm:text-sm">
                {current.subtitle}
              </p>
            )}
          </div>

          {visible.length > 1 && (
            <div className="hidden shrink-0 items-center gap-1 sm:flex">
              <button
                type="button"
                aria-label="Previous banner"
                onClick={() =>
                  setIndex((prev) => (prev - 1 + visible.length) % visible.length)
                }
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur-xs transition hover:bg-black/40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next banner"
                onClick={() => setIndex((prev) => (prev + 1) % visible.length)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur-xs transition hover:bg-black/40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Bottom Action Row: CTA + Slide Dots */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          {isReferralBanner && onReferralClick ? (
            <button
              type="button"
              onClick={onReferralClick}
              className="rounded-xl bg-white px-4 py-1.5 text-xs font-extrabold text-zinc-900 shadow-xs transition hover:bg-zinc-100 sm:py-2"
            >
              {current.ctaText || "Get My Code"} →
            </button>
          ) : (
            <a
              href={current.ctaHref || "#restaurants-list"}
              className="rounded-xl bg-white px-4 py-1.5 text-xs font-extrabold text-zinc-900 shadow-xs transition hover:bg-zinc-100 sm:py-2"
            >
              {current.ctaText || "Order Now"} →
            </a>
          )}

          {visible.length > 1 && (
            <div className="flex items-center gap-1.5">
              {visible.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  aria-label={`Banner ${i + 1}`}
                  onClick={() => setIndex(i)}
                  className={`h-1.5 rounded-full transition-all ${
                    i === safeIndex ? "w-6 bg-white" : "w-1.5 bg-white/50"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
