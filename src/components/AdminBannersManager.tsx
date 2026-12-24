"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ImagePlus, Plus, Sparkles, Trash2 } from "lucide-react";
import { compressImageFile } from "@/lib/image-compress";

interface AdminBannerItem {
  id: string;
  title: string;
  subtitle: string | null;
  badgeText: string | null;
  ctaText: string;
  ctaHref: string;
  bgGradient: string;
  imageUrl: string | null;
  areaSlug: string | null;
  isActive: boolean;
  sortOrder: number;
}

const PRESET_BANNER_IMAGES = [
  { label: "Pizza", url: "/categories/pizza.jpg" },
  { label: "Burger", url: "/categories/zinger.jpg" },
  { label: "Shawarma", url: "/categories/shawarma.jpg" },
  { label: "Nuggets", url: "/categories/nuggets.jpg" },
  { label: "Biryani", url: "/categories/biryani.jpg" },
];

const GRADIENT_OPTIONS = [
  { id: "crimson", label: "Chaskbox Crimson", preview: "from-[#E4002B] to-[#FF6A00]" },
  { id: "amber", label: "Warm Gold / Amber", preview: "from-amber-500 to-orange-600" },
  { id: "emerald", label: "Fresh Emerald", preview: "from-emerald-600 to-teal-700" },
  { id: "indigo", label: "Royal Indigo", preview: "from-indigo-600 to-purple-700" },
  { id: "dark", label: "Midnight Black", preview: "from-zinc-900 to-zinc-700" },
];

export function AdminBannersManager() {
  const [banners, setBanners] = useState<AdminBannerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [badgeText, setBadgeText] = useState("FLASH DEAL");
  const [ctaText, setCtaText] = useState("Order Now");
  const [ctaHref, setCtaHref] = useState("#restaurants-list");
  const [bgGradient, setBgGradient] = useState("crimson");
  const [imageUrl, setImageUrl] = useState("/categories/biryani.jpg");
  const [areaSlug, setAreaSlug] = useState("all");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/banners", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { banners?: AdminBannerItem[] } | null) => {
        if (active && d?.banners) setBanners(d.banners);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const { dataUrl } = await compressImageFile(file, "banner");
      setImageUrl(dataUrl);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not compress banner image."
      );
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/banners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          subtitle,
          badgeText,
          ctaText,
          ctaHref,
          bgGradient,
          imageUrl,
          areaSlug,
          sortOrder: banners.length + 1,
        }),
      });
      const data = (await res.json()) as {
        banner?: AdminBannerItem;
        error?: string;
      };
      if (!res.ok || !data.banner) {
        setError(data.error ?? "Could not create banner.");
        return;
      }
      setBanners((prev) => [...prev, data.banner!]);
      setTitle("");
      setSubtitle("");
    } catch {
      setError("Network error while creating banner.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(banner: AdminBannerItem) {
    const next = !banner.isActive;
    const res = await fetch("/api/admin/banners", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: banner.id, isActive: next }),
    });
    if (res.ok) {
      setBanners((prev) =>
        prev.map((b) => (b.id === banner.id ? { ...b, isActive: next } : b))
      );
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/admin/banners?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setBanners((prev) => prev.filter((b) => b.id !== id));
    }
  }

  const activeGradientPreview =
    GRADIENT_OPTIONS.find((g) => g.id === bgGradient)?.preview ??
    GRADIENT_OPTIONS[0].preview;

  return (
    <div className="min-w-0 space-y-5 overflow-x-clip">
      <form
        onSubmit={handleCreate}
        className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs sm:p-5"
      >
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-zinc-900 sm:text-base">
          <Sparkles className="h-4 w-4 shrink-0 text-[#E4002B]" />
          <span>Create Homepage Flash Deal Banner</span>
        </h2>
        <p className="mt-0.5 text-xs text-zinc-500">
          Shown in the top auto-sliding promotional banner carousel on the Chaskbox homepage.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Headline
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekend Pizza Deal — Free Delivery in Dhok Amb!"
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
            />
          </div>

          <div className="min-w-0">
            <label className="block text-xs font-bold text-zinc-700">
              Badge Text
            </label>
            <input
              type="text"
              maxLength={40}
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              placeholder="FLASH DEAL"
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
            />
          </div>

          <div className="min-w-0 sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Subtitle (Optional)
            </label>
            <input
              type="text"
              maxLength={200}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Order from local kitchens and pay Cash on Delivery."
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
            />
          </div>

          <div className="min-w-0">
            <label className="block text-xs font-bold text-zinc-700">
              Button Text
            </label>
            <input
              type="text"
              maxLength={40}
              value={ctaText}
              onChange={(e) => setCtaText(e.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
            />
          </div>

          <div className="min-w-0">
            <label className="block text-xs font-bold text-zinc-700">
              Target Area
            </label>
            <select
              value={areaSlug}
              onChange={(e) => setAreaSlug(e.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
            >
              <option value="all">All Areas (Global)</option>
              <option value="sohawa">Sohawa Only</option>
              <option value="gujar-khan">Gujar Khan Only</option>
              <option value="dhok-amb">Dhok Amb Only</option>
              <option value="jhelum">Jhelum Only</option>
              <option value="chakwal">Chakwal Only</option>
              <option value="dina">Dina Only</option>
            </select>
          </div>

          <div className="min-w-0">
            <label className="block text-xs font-bold text-zinc-700">
              Color Theme
            </label>
            <select
              value={bgGradient}
              onChange={(e) => setBgGradient(e.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
            >
              {GRADIENT_OPTIONS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label className="block text-xs font-bold text-zinc-700">
              Link URL (Optional)
            </label>
            <input
              type="text"
              maxLength={250}
              value={ctaHref}
              onChange={(e) => setCtaHref(e.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
            />
          </div>

          <div className="min-w-0 sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div
                className={`relative h-16 w-28 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br ${activeGradientPreview}`}
              >
                {imageUrl && (
                  <Image
                    src={imageUrl}
                    alt="Banner preview"
                    fill
                    unoptimized
                    className="object-cover opacity-85"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {PRESET_BANNER_IMAGES.map((img) => (
                  <button
                    key={img.url}
                    type="button"
                    onClick={() => setImageUrl(img.url)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      imageUrl === img.url
                        ? "border-[#E4002B] bg-rose-50 text-[#E4002B]"
                        : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    {img.label}
                  </button>
                ))}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E4002B] hover:text-[#E4002B]">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Upload Image</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#E4002B] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50 sm:w-auto sm:py-2"
        >
          <Plus className="h-4 w-4" />
          <span>{saving ? "Adding..." : "Publish Banner"}</span>
        </button>
      </form>

      <div className="space-y-3">
        {loading ? (
          <p className="text-xs text-zinc-500">Loading banners...</p>
        ) : banners.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-xs text-zinc-500">
            No homepage banners yet.
          </p>
        ) : (
          banners.map((banner) => {
            const grad =
              GRADIENT_OPTIONS.find((g) => g.id === banner.bgGradient)?.preview ??
              GRADIENT_OPTIONS[0].preview;
            return (
              <div
                key={banner.id}
                className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:p-4"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div
                    className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br ${grad}`}
                  >
                    {banner.imageUrl && (
                      <Image
                        src={banner.imageUrl}
                        alt={banner.title}
                        fill
                        unoptimized
                        className="object-cover opacity-85"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {banner.badgeText && (
                        <span className="rounded bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-[#E4002B]">
                          {banner.badgeText}
                        </span>
                      )}
                      <span className="text-[11px] font-bold text-zinc-400">
                        {banner.areaSlug ? `Area: ${banner.areaSlug}` : "All Areas"}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-sm font-extrabold text-zinc-900">
                      {banner.title}
                    </p>
                    {banner.subtitle && (
                      <p className="truncate text-xs text-zinc-500">
                        {banner.subtitle}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-zinc-100 pt-2.5 sm:shrink-0 sm:border-t-0 sm:pt-0">
                  <button
                    type="button"
                    onClick={() => void handleToggle(banner)}
                    className={`flex-1 rounded-xl px-3 py-2 text-xs font-bold transition sm:flex-initial sm:py-1.5 ${
                      banner.isActive
                        ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200/70"
                        : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70"
                    }`}
                  >
                    {banner.isActive ? "Active" : "Paused"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(banner.id)}
                    aria-label="Delete banner"
                    className="inline-flex items-center justify-center rounded-xl border border-zinc-200 p-2 text-zinc-500 transition hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
