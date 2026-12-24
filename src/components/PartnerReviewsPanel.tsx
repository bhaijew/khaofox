"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  MessageSquareReply,
  RefreshCw,
  Send,
  Star,
  Trash2,
} from "lucide-react";
import type { RestaurantReview } from "@/app/api/reviews/route";

interface PartnerReviewsPanelProps {
  restaurantName: string;
}

export function PartnerReviewsPanel({
  restaurantName,
}: PartnerReviewsPanelProps) {
  const [reviews, setReviews] = useState<RestaurantReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "unreplied" | "replied">("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftReply, setDraftReply] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedNoticeId, setSavedNoticeId] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/partner/reviews", { cache: "no-store" });
      const data = (await res.json()) as {
        reviews?: RestaurantReview[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Could not load reviews.");
      }
      setReviews(data.reviews ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load customer reviews."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadReviews();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadReviews]);

  async function saveReply(reviewId: string, reply: string | null) {
    const prevReviews = reviews;
    const optimisticReply = reply && reply.trim().length > 0 ? reply.trim() : null;
    // Instant optimistic UI update so partner doesn't wait on network!
    setReviews((prev) =>
      prev.map((rv) =>
        rv.id === reviewId
          ? {
              ...rv,
              partnerReply: optimisticReply,
              partnerRepliedAt: optimisticReply ? new Date().toISOString() : null,
            }
          : rv
      )
    );
    setEditingId(null);
    setDraftReply("");
    setSavedNoticeId(reviewId);
    setSavingId(reviewId);
    setError(null);
    try {
      const res = await fetch("/api/partner/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, reply: optimisticReply }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        partnerReply?: string | null;
        partnerRepliedAt?: string | null;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Could not save reply.");
      }
      setReviews((prev) =>
        prev.map((rv) =>
          rv.id === reviewId
            ? {
                ...rv,
                partnerReply: data.partnerReply ?? null,
                partnerRepliedAt: data.partnerRepliedAt ?? null,
              }
            : rv
        )
      );
      window.setTimeout(() => {
        setSavedNoticeId((cur) => (cur === reviewId ? null : cur));
      }, 2500);
    } catch (err) {
      setReviews(prevReviews);
      setSavedNoticeId(null);
      setError(err instanceof Error ? err.message : "Could not save reply.");
    } finally {
      setSavingId(null);
    }
  }

  const totalReviews = reviews.length;
  const repliedCount = reviews.filter((r) => Boolean(r.partnerReply)).length;
  const unrepliedCount = totalReviews - repliedCount;
  const avgRating =
    totalReviews > 0
      ? (
          reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews
        ).toFixed(1)
      : "—";

  const visibleReviews = reviews.filter((r) => {
    if (filter === "unreplied") return !r.partnerReply;
    if (filter === "replied") return Boolean(r.partnerReply);
    return true;
  });

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xs">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-zinc-900">
            <MessageSquareReply className="h-5 w-5 text-[#E4002B]" />
            Customer Reviews &amp; Replies
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Reply publicly as <strong>{restaurantName}</strong> — replies appear
            right under each customer review on your storefront.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadReviews()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-[5px] border border-zinc-200 bg-white p-2.5 text-center shadow-2xs sm:p-4">
          <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-zinc-400 sm:text-[11px]">
            Avg Rating
          </p>
          <p className="mt-1 flex items-center justify-center gap-1 text-lg font-black text-zinc-900 sm:text-2xl">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400 sm:h-5 sm:w-5" />
            {avgRating}
          </p>
        </div>
        <div className="rounded-[5px] border border-zinc-200 bg-white p-2.5 text-center shadow-2xs sm:p-4">
          <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-zinc-400 sm:text-[11px]">
            Needs Reply
          </p>
          <p className="mt-1 text-lg font-black text-[#E4002B] sm:text-2xl">
            {unrepliedCount}
          </p>
        </div>
        <div className="rounded-[5px] border border-zinc-200 bg-white p-2.5 text-center shadow-2xs sm:p-4">
          <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-zinc-400 sm:text-[11px]">
            Replied
          </p>
          <p className="mt-1 text-lg font-black text-emerald-600 sm:text-2xl">
            {repliedCount}
          </p>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: "all", label: `All (${totalReviews})` },
            { key: "unreplied", label: `Needs Reply (${unrepliedCount})` },
            { key: "replied", label: `Replied (${repliedCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              filter === tab.key
                ? "bg-[#E4002B] text-white shadow-xs"
                : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white p-10 text-sm text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#E4002B]" />
          Loading customer reviews...
        </div>
      ) : visibleReviews.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center">
          <p className="text-sm font-bold text-zinc-700">
            {totalReviews === 0
              ? "No customer reviews yet."
              : "No reviews in this filter."}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            When customers rate your restaurant, their reviews will show up here
            so you can reply directly.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleReviews.map((rv) => {
            const isEditing = editingId === rv.id;
            const isSaving = savingId === rv.id;
            return (
              <article
                key={rv.id}
                className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-zinc-900">
                        {rv.customerName}
                      </p>
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {rv.rating}/5
                      </span>
                      {savedNoticeId === rv.id && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Saved
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {new Date(rv.createdAt).toLocaleString("en-PK", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                        hour12: true,
                      })}
                    </p>
                  </div>

                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(rv.id);
                        setDraftReply(rv.partnerReply ?? "");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-rose-200 hover:bg-rose-50 hover:text-[#E4002B]"
                    >
                      <MessageSquareReply className="h-3.5 w-3.5" />
                      {rv.partnerReply ? "Edit Reply" : "Reply"}
                    </button>
                  )}
                </div>

                {rv.comment ? (
                  <p className="mt-2.5 text-sm leading-relaxed text-zinc-700">
                    &ldquo;{rv.comment}&rdquo;
                  </p>
                ) : (
                  <p className="mt-2 text-xs italic text-zinc-400">
                    Rated {rv.rating} stars without a written comment.
                  </p>
                )}

                {rv.partnerReply && !isEditing && (
                  <div className="mt-3 rounded-xl border border-rose-100 bg-rose-50/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-extrabold text-[#E4002B]">
                        Your Official Reply
                      </p>
                      {rv.partnerRepliedAt && (
                        <span className="text-[10px] text-zinc-400">
                          {new Date(rv.partnerRepliedAt).toLocaleDateString(
                            "en-PK",
                            { day: "2-digit", month: "short" }
                          )}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-700">
                      {rv.partnerReply}
                    </p>
                  </div>
                )}

                {rv.customerReply && (
                  <div className="mt-2 rounded-xl border border-blue-100 bg-blue-50/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-extrabold text-blue-700">
                        Customer Reply ({rv.customerName})
                      </p>
                      {rv.customerRepliedAt && (
                        <span className="text-[10px] text-zinc-400">
                          {new Date(rv.customerRepliedAt).toLocaleDateString(
                            "en-PK",
                            { day: "2-digit", month: "short" }
                          )}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-700">
                      {rv.customerReply}
                    </p>
                  </div>
                )}

                {isEditing && (
                  <div className="mt-3 space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                    <label className="block text-[11px] font-bold text-zinc-700">
                      Reply as {restaurantName} (visible publicly on storefront)
                    </label>
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={draftReply}
                      onChange={(e) => setDraftReply(e.target.value)}
                      placeholder="Thank you so much for your order! We look forward to serving you again..."
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-[#E4002B]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] text-zinc-400">
                        {draftReply.trim().length}/500 characters
                      </span>
                      <div className="flex items-center gap-2">
                        {rv.partnerReply && (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => void saveReply(rv.id, null)}
                            className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete Reply
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => {
                            setEditingId(null);
                            setDraftReply("");
                          }}
                          className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-bold text-zinc-600 hover:bg-zinc-100"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isSaving || draftReply.trim().length === 0}
                          onClick={() => void saveReply(rv.id, draftReply.trim())}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#E4002B] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#C20024] disabled:opacity-50"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          Post Reply
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
