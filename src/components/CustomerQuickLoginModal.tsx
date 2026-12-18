"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  User,
  X,
} from "lucide-react";

export interface AuthenticatedCustomer {
  customerId?: string;
  name: string;
  phone: string;
  email?: string;
  defaultAddress: string | null;
}

interface CustomerQuickLoginModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (customer: AuthenticatedCustomer) => void;
}

export function CustomerQuickLoginModal({
  open,
  onClose,
  onSuccess,
}: CustomerQuickLoginModalProps) {
  const [tab, setTab] = useState<"whatsapp" | "email">("whatsapp");

  // WhatsApp OTP state
  const [waStep, setWaStep] = useState<"phone" | "otp" | "name">("phone");
  const [waPhone, setWaPhone] = useState("");
  const [waOtp, setWaOtp] = useState("");
  const [waName, setWaName] = useState("");
  const [waVerifiedPhone, setWaVerifiedPhone] = useState("");

  // Email login state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  async function handleSendWhatsAppOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (waPhone.trim().length < 10) {
      setError("Please enter a valid WhatsApp number (e.g. 0300-1234567).");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/customer/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "whatsapp",
          target: waPhone.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not send WhatsApp verification code.");
        return;
      }
      setWaStep("otp");
      setNotice("4-digit verification code sent to your WhatsApp!");
    } catch {
      setError("Network error while sending code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyWhatsAppOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!/^\d{4}$/.test(waOtp.trim())) {
      setError("Please enter the 4-digit code sent to your WhatsApp.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/customer/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "whatsapp",
          target: waPhone.trim(),
          code: waOtp.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        isNewCustomer?: boolean;
        phone?: string;
        customer?: AuthenticatedCustomer;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Invalid or expired code.");
        return;
      }
      if (data.customer) {
        onSuccess(data.customer);
        return;
      }
      if (data.isNewCustomer) {
        setWaVerifiedPhone(data.phone || waPhone.trim());
        setWaStep("name");
        setNotice("WhatsApp verified! Enter your name to finish.");
      }
    } catch {
      setError("Network error while verifying code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteWhatsAppSignup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (waName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/customer/whatsapp-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: waVerifiedPhone || waPhone.trim(),
          name: waName.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        customer?: AuthenticatedCustomer;
        error?: string;
      };
      if (!res.ok || !data.customer) {
        setError(data.error ?? "Could not complete signup.");
        return;
      }
      onSuccess(data.customer);
    } catch {
      setError("Network error while creating account.");
    } finally {
      setBusy(false);
    }
  }

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch("/api/customer/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        customer?: AuthenticatedCustomer;
        error?: string;
      };
      if (!res.ok || !data.customer) {
        setError(data.error ?? "Invalid email or password.");
        return;
      }
      onSuccess(data.customer);
    } catch {
      setError("Network error while logging in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 bg-rose-50/60 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-extrabold text-zinc-900">
              <Lock className="h-4 w-4 text-[#E11D48]" />
              <span>Login Required to Place Order</span>
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              Your cart is saved! Sign in quickly to confirm your order and
              track it live.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login modal"
            className="rounded-xl p-1.5 text-zinc-400 hover:bg-white hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          {/* Method Switcher */}
          <div className="grid grid-cols-2 rounded-xl bg-zinc-100 p-1">
            <button
              type="button"
              onClick={() => {
                setTab("whatsapp");
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                tab === "whatsapp"
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-zinc-600"
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp OTP</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("email");
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                tab === "email"
                  ? "bg-white text-[#E11D48] shadow-xs"
                  : "text-zinc-600"
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Email &amp; Password</span>
            </button>
          </div>

          {error && (
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}
          {notice && (
            <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{notice}</span>
            </p>
          )}

          {tab === "whatsapp" ? (
            waStep === "phone" ? (
              <form
                onSubmit={handleSendWhatsAppOtp}
                className="mt-4 space-y-3"
              >
                <div>
                  <label className="block text-xs font-bold text-zinc-700">
                    WhatsApp Number
                  </label>
                  <div className="relative mt-1">
                    <Phone className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="tel"
                      required
                      autoFocus
                      value={waPhone}
                      onChange={(e) => setWaPhone(e.target.value)}
                      placeholder="0300-1234567"
                      className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Send 4-Digit WhatsApp Code</span>
                </button>
              </form>
            ) : waStep === "otp" ? (
              <form
                onSubmit={handleVerifyWhatsAppOtp}
                className="mt-4 space-y-3"
              >
                <div>
                  <label className="block text-xs font-bold text-zinc-700">
                    Enter 4-Digit Code sent to {waPhone}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    autoFocus
                    value={waOtp}
                    onChange={(e) =>
                      setWaOtp(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="1234"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-center font-mono text-lg font-extrabold tracking-[0.5em] outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setWaStep("phone");
                      setWaOtp("");
                      setNotice(null);
                    }}
                    className="rounded-xl border border-zinc-200 px-3.5 py-2.5 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
                  >
                    Change
                  </button>
                  <button
                    type="submit"
                    disabled={busy || waOtp.length !== 4}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Verify &amp; Continue</span>
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={handleCompleteWhatsAppSignup}
                className="mt-4 space-y-3"
              >
                <div>
                  <label className="block text-xs font-bold text-zinc-700">
                    Your Full Name
                  </label>
                  <div className="relative mt-1">
                    <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      required
                      autoFocus
                      maxLength={120}
                      value={waName}
                      onChange={(e) => setWaName(e.target.value)}
                      placeholder="e.g. Ali Raza"
                      className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[#E11D48]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E11D48] py-2.5 text-sm font-bold text-white transition hover:bg-[#BE123C] disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Complete Signup &amp; Continue Order</span>
                </button>
              </form>
            )
          ) : (
            <form onSubmit={handleEmailLogin} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-zinc-700">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm outline-none focus:border-[#E11D48]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-zinc-700">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm outline-none focus:border-[#E11D48]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E11D48] py-2.5 text-sm font-bold text-white transition hover:bg-[#BE123C] disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Log In &amp; Continue Order</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
