"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Gift,
  KeyRound,
  Loader2,
  Lock,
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
  hasCustomPassword?: boolean;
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
  const [tab, setTab] = useState<"password" | "whatsapp">("password");

  // Password login state (accepts WhatsApp Number OR Email + Password — ZERO OTP!)
  const [identifier, setIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // WhatsApp OTP signup / 1-time verification state
  const [waStep, setWaStep] = useState<"phone" | "otp" | "signup" | "set_pw">(
    "phone"
  );
  const [waPhone, setWaPhone] = useState("");
  const [waOtp, setWaOtp] = useState("");
  const [waName, setWaName] = useState("");
  const [waPassword, setWaPassword] = useState("");
  const [waReferralCode, setWaReferralCode] = useState("");
  const [referralEnabled, setReferralEnabled] = useState(true);
  const [waVerifiedPhone, setWaVerifiedPhone] = useState("");
  const [pendingCustomer, setPendingCustomer] =
    useState<AuthenticatedCustomer | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch("/api/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { referralEnabled?: boolean } | null) => {
        if (active && typeof d?.referralEnabled === "boolean") {
          setReferralEnabled(d.referralEnabled);
        }
      })
      .catch(() => {});
    void Promise.resolve().then(() => {
      if (!active || typeof window === "undefined") return;
      const urlRef = new URLSearchParams(window.location.search).get("ref");
      if (urlRef) {
        setWaReferralCode((prev) => prev || urlRef.trim().toUpperCase());
      }
    });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch("/api/customer/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password: loginPassword,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        needsOtpFirst?: boolean;
        customer?: AuthenticatedCustomer;
        error?: string;
      };
      if (!res.ok || !data.customer) {
        if (data.needsOtpFirst) {
          setWaPhone(identifier.trim());
          setTab("whatsapp");
          setWaStep("phone");
        }
        setError(data.error ?? "Invalid WhatsApp number / email or password.");
        return;
      }
      onSuccess(data.customer);
    } catch {
      setError("Network error while logging in.");
    } finally {
      setBusy(false);
    }
  }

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
      setNotice("4-digit code sent to your WhatsApp (1-time verification)!");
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
        needsPasswordSetup?: boolean;
        phone?: string;
        customer?: AuthenticatedCustomer;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Invalid or expired code.");
        return;
      }
      if (data.customer) {
        if (data.needsPasswordSetup) {
          setPendingCustomer(data.customer);
          setWaPassword("");
          setWaStep("set_pw");
          setNotice(
            "Verified! Set a password once so you never need OTP again."
          );
          return;
        }
        onSuccess(data.customer);
        return;
      }
      if (data.isNewCustomer) {
        setWaVerifiedPhone(data.phone || waPhone.trim());
        setWaStep("signup");
        setNotice(
          "WhatsApp verified! Enter your name & set a password for future logins."
        );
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
    if (waPassword.length < 6) {
      setError("Please set a password of at least 6 characters.");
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
          password: waPassword,
          referralCode: referralEnabled ? waReferralCode.trim() : "",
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

  async function handleSetOneTimePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (waPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/customer/set-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password: waPassword,
          referralCode: referralEnabled ? waReferralCode.trim() : "",
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not save password.");
        return;
      }
      if (pendingCustomer) {
        onSuccess({ ...pendingCustomer, hasCustomPassword: true });
      }
    } catch {
      setError("Network error while saving password.");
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
              <Lock className="h-4 w-4 text-[#E4002B]" />
              <span>Login or Create Account to Order</span>
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              Your cart is saved! Set a password once and log in anytime with
              your WhatsApp number — no repeated OTPs.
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
          {waStep !== "set_pw" && (
            <div className="grid grid-cols-2 rounded-xl bg-zinc-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab("password");
                  setError(null);
                  setNotice(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  tab === "password"
                    ? "bg-white text-[#E4002B] shadow-xs"
                    : "text-zinc-600"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>Login (Password)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("whatsapp");
                  setError(null);
                  setNotice(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  tab === "whatsapp"
                    ? "bg-white text-emerald-700 shadow-xs"
                    : "text-zinc-600"
                }`}
              >
                <svg
                  viewBox="0 0 32 32"
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                >
                  <path
                    fill="#25D366"
                    d="M16 3C8.82 3 3 8.82 3 16c0 2.31.61 4.56 1.77 6.54L3 29l6.65-1.74A12.93 12.93 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3Z"
                  />
                  <path
                    fill="#FFFFFF"
                    d="M22.36 19.35c-.34-.17-2.01-.99-2.32-1.1-.31-.12-.54-.17-.77.17-.23.34-.88 1.1-1.08 1.33-.2.23-.4.25-.74.08-.34-.17-1.44-.53-2.74-1.69-1.01-.9-1.7-2.02-1.9-2.36-.2-.34-.02-.52.15-.69.15-.15.34-.4.51-.6.17-.2.23-.34.34-.57.11-.23.06-.43-.03-.6-.09-.17-.77-1.85-1.05-2.53-.28-.66-.56-.57-.77-.58h-.65c-.23 0-.6.09-.91.43-.31.34-1.2 1.17-1.2 2.85s1.23 3.31 1.4 3.54c.17.23 2.42 3.7 5.87 5.19.82.35 1.46.56 1.96.72.82.26 1.57.22 2.16.14.66-.1 2.01-.82 2.29-1.62.29-.8.29-1.48.2-1.62-.09-.14-.31-.23-.65-.4Z"
                  />
                </svg>
                <span>New / WhatsApp OTP</span>
              </button>
            </div>
          )}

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

          {tab === "password" && waStep !== "set_pw" ? (
            <form onSubmit={handlePasswordLogin} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-zinc-700">
                  WhatsApp Number or Email
                </label>
                <div className="relative mt-1">
                  <Phone className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    required
                    autoFocus
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="0300-1234567 or you@example.com"
                    className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[#E4002B]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-zinc-700">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm outline-none focus:border-[#E4002B]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E4002B] py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Log In &amp; Continue Order</span>
              </button>
              <p className="text-center text-[11px] text-zinc-500">
                New customer or forgot password?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setTab("whatsapp");
                    setWaStep("phone");
                    setError(null);
                  }}
                  className="font-bold text-emerald-700 underline"
                >
                  Verify once with WhatsApp OTP
                </button>
              </p>
            </form>
          ) : waStep === "phone" ? (
            <form onSubmit={handleSendWhatsAppOtp} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-zinc-700">
                  WhatsApp Number (1-Time Verification)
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
                <p className="mt-1 text-[11px] text-zinc-500">
                  You&apos;ll set a password right after verifying so you won&apos;t
                  need OTP next time.
                </p>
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
            <form onSubmit={handleVerifyWhatsAppOtp} className="mt-4 space-y-3">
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
          ) : waStep === "signup" ? (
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
                    className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[#E4002B]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-zinc-700">
                  Set Password (for future logins without OTP)
                </label>
                <div className="relative mt-1">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    maxLength={200}
                    value={waPassword}
                    onChange={(e) => setWaPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[#E4002B]"
                  />
                </div>
              </div>
              {referralEnabled && (
                <div>
                  <label className="block text-xs font-bold text-zinc-700">
                    Referral Code (Optional — Get Rs. 150 OFF)
                  </label>
                  <div className="relative mt-1">
                    <Gift className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#E4002B]" />
                    <input
                      type="text"
                      maxLength={20}
                      value={waReferralCode}
                      onChange={(e) =>
                        setWaReferralCode(e.target.value.toUpperCase())
                      }
                      placeholder="e.g. KF-A1B2C3"
                      className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 font-mono text-sm uppercase outline-none focus:border-[#E4002B]"
                    />
                  </div>
                </div>
              )}
              <button
                type="submit"
                disabled={busy || waPassword.length < 6}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E4002B] py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Save Account &amp; Continue Order</span>
              </button>
            </form>
          ) : (
            <form
              onSubmit={handleSetOneTimePassword}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="block text-xs font-bold text-zinc-700">
                  Set Your Login Password (1-Time)
                </label>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Next time simply log in with your WhatsApp number + this
                  password — no OTP needed!
                </p>
                <div className="relative mt-2">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="password"
                    required
                    autoFocus
                    minLength={6}
                    maxLength={200}
                    value={waPassword}
                    onChange={(e) => setWaPassword(e.target.value)}
                    placeholder="Create password (min 6 chars)"
                    className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[#E4002B]"
                  />
                </div>
              </div>
              {referralEnabled && (
                <div>
                  <label className="block text-xs font-bold text-zinc-700">
                    Referral Code (Optional — Get Rs. 150 OFF)
                  </label>
                  <div className="relative mt-1">
                    <Gift className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#E4002B]" />
                    <input
                      type="text"
                      maxLength={20}
                      value={waReferralCode}
                      onChange={(e) =>
                        setWaReferralCode(e.target.value.toUpperCase())
                      }
                      placeholder="e.g. KF-A1B2C3"
                      className="w-full rounded-xl border border-zinc-200 py-2.5 pr-3 pl-9 font-mono text-sm uppercase outline-none focus:border-[#E4002B]"
                    />
                  </div>
                </div>
              )}
              <button
                type="submit"
                disabled={busy || waPassword.length < 6}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E4002B] py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Save Password &amp; Continue Order</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
