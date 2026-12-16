"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Lock, Mail } from "lucide-react";

export default function PartnerLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/partner/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = (await response.json()) as { ok?: boolean; error?: string };

      if (!response.ok || !data.ok) {
        setError(data.error ?? "Invalid email or password.");
        return;
      }

      router.push("/partner");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      <header className="border-b border-zinc-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center">
            <Image
              src="/khaofox-logo.png"
              alt="Khaofox"
              width={150}
              height={47}
              className="h-9 w-auto object-contain"
            />
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:py-16">
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
          <span className="inline-block rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-[#E11D48]">
            Restaurant Partner Panel
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-zinc-900">
            Log in to your kitchen
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            View incoming Cash on Delivery orders and update order status.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="partner-email"
                className="block text-xs font-semibold text-zinc-700"
              >
                Email Address
              </label>
              <div className="relative mt-1">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  id="partner-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="kitchen@zeelema.pk"
                  className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[#E11D48]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="partner-password"
                className="block text-xs font-semibold text-zinc-700"
              >
                Password
              </label>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  id="partner-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[#E11D48]"
                />
              </div>
            </div>

            {error && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#E11D48] py-2.5 text-sm font-bold text-white transition hover:bg-[#BE123C] disabled:opacity-50"
            >
              {submitting ? "Logging in..." : "Log in to Dashboard"}
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-zinc-500">
            New restaurant?{" "}
            <Link
              href="/partner/register"
              className="font-bold text-[#E11D48] hover:underline"
            >
              Register your kitchen
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
