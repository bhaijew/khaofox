"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ImagePlus, Plus, Sparkles, Trash2 } from "lucide-react";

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
  { label: "Biryani", url: "/categories/biryani.jpg" },
  { label: "Pizza", url: "/categories/pizza.jpg" },
  { label: "Karahi", url: "/categories/karahi.jpg" },
  { label: "BBQ", url: "/categories/bbq.jpg" },
  { label: "Zinger", url: "/categories/zinger.jpg" },
];

const GRADIENT_OPTIONS = [
  { id: "crimson", label: "Khaofox Crimson", preview: "from-[#E11D48] to-[#9F1239]" },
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

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Please upload a PNG, JPG, or WebP image.");
      return;
    }
    if (file.size > 750 * 1024) {
      setError("Banner image must be smaller than 750 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageUrl(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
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

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xs"
      >
        <h2 className="flex items-center gap-2 text-base font-extrabold text-zinc-900">
          <Sparkles className="h-4 w-4 text-[#E11D48]" />
          <span>Create Homepage Flash Deal Banner</span>
        </h2>
        <p className="mt-0.5 text-xs text-zinc-500">
          Shown in the top auto-sliding promotional banner carousel on the Khaofox homepage.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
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
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E11D48]"
            />
            <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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
          <div>
            <label className="block text-xs font-bold text-zinc-700">
              Badge Text
            </label>
            <input
              type="text"
              maxLength={40}
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              placeholder="FLASH DEAL"
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E11D48]"
            />
            <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Subtitle (Optional)
            </label>
            <input
              type="text"
              maxLength={200}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Order from local kitchens and pay Cash on Delivery."
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E11D48]"
            />
            <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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
          <div>
            <label className="block text-xs font-bold text-zinc-700">
              Button Text
            </label>
            <input
              type="text"
              maxLength={40}
              value={ctaText}
              onChange={(e) => setCtaText(e.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E11D48]"
            />
            <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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
          <div>
            <label className="block text-xs font-bold text-zinc-700">
              Target Area
            </label>
            <select
              value={areaSlug}
              onChange={(e) => setAreaSlug(e.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#E11D48]"
            >
              <option value="all">All Areas (Global)</option>
              <option value="sohawa">Sohawa Only</option>
              <option value="gujar-khan">Gujar Khan Only</option>
              <option value="dhok-amb">Dhok Amb Only</option>
            </select>
            <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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
          <div>
            <label className="block text-xs font-bold text-zinc-700">
              Color Theme
            </label>
            <select
              value={bgGradient}
              onChange={(e) => setBgGradient(e.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#E11D48]"
            >
              {GRADIENT_OPTIONS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
            <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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
          <div>
            <label className="block text-xs font-bold text-zinc-700">
              Link URL (Optional)
            </label>
            <input
              type="text"
              maxLength={250}
              value={ctaHref}
              onChange={(e) => setCtaHref(e.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E11D48]"
            />
            <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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

        {error && (
          <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#E11D48] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#BE123C] disabled:opacity-50"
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
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div
                    className={`relative h-12 w-16 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br ${grad}`}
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
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {banner.badgeText && (
                        <span className="rounded bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-[#E11D48]">
                          {banner.badgeText}
                        </span>
                      )}
                      <span className="text-xs font-bold text-zinc-400">
                        {banner.areaSlug ? `Area: ${banner.areaSlug}` : "All Areas"}
                      </span>
                      <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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
                    <p className="truncate text-sm font-extrabold text-zinc-900">
                      {banner.title}
                    </p>
                    {banner.subtitle && (
                      <p className="truncate text-xs text-zinc-500">
                        {banner.subtitle}
                      </p>
                    )}
                    <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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
                  <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggle(banner)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                      banner.isActive
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-zinc-100 text-zinc-600"
                    }`}
                  >
                    {banner.isActive ? "Active" : "Paused"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(banner.id)}
                    aria-label="Delete banner"
                    className="rounded-xl border border-zinc-200 p-2 text-zinc-500 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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
                <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700">
              Banner Background Image (Pick Preset or Upload Custom Photo)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRESET_BANNER_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageUrl(img.url)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    imageUrl === img.url
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {img.label}
                </button>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#E11D48] hover:text-[#E11D48]">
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
            );
          })
        )}
      </div>
    </div>
  );
}
