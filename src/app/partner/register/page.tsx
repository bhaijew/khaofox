"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  LocateFixed,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Store,
} from "lucide-react";

export default function PartnerRegisterPage() {
  const router = useRouter();
  const [restaurantName, setRestaurantName] = useState("");
  const [areaSlug, setAreaSlug] = useState("sohawa");
  const [fullAddress, setFullAddress] = useState("");
  const [locating, setLocating] = useState(false);

  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpDigits, setOtpDigits] = useState<[string, string, string, string]>([
    "",
    "",
    "",
    "",
  ]);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [whatsappVerified, setWhatsappVerified] = useState(false);

  const otpCode = otpDigits.join("");

  const [deliveryTimeMins, setDeliveryTimeMins] = useState(30);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleAutoFetchLocation() {
    setError(null);
    if (!navigator.geolocation) {
      setError(
        "Geolocation is not supported by your browser. Please enter address manually."
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`
          );
          if (res.ok) {
            const data = (await res.json()) as { display_name?: string };
            if (data.display_name) {
              setFullAddress(data.display_name.slice(0, 380));
              setLocating(false);
              return;
            }
          }
          setFullAddress(
            `Lat ${latitude.toFixed(5)}, Lng ${longitude.toFixed(5)}`
          );
        } catch {
          setError(
            "Could not fetch address name. Please enter address manually."
          );
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setError(
          "Location permission denied. Please enter your full address manually."
        );
      },
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  }

  async function handleSendOtp() {
    setError(null);
    if (phone.trim().length < 10) {
      setError("Please enter a valid WhatsApp number (e.g. 03001234567).");
      return;
    }

    setOtpSending(true);
    try {
      const res = await fetch("/api/customer/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "whatsapp", target: phone }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not send WhatsApp OTP.");
        return;
      }
      setOtpSent(true);
      setOtpDigits(["", "", "", ""]);
    } catch {
      setError("Network error while sending WhatsApp OTP.");
    } finally {
      setOtpSending(false);
    }
  }

  async function handleVerifyOtp() {
    setError(null);
    if (!/^\d{4}$/.test(otpCode.trim())) {
      setError("Please enter the 4-digit WhatsApp code.");
      return;
    }

    setOtpVerifying(true);
    try {
      const res = await fetch("/api/customer/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "whatsapp",
          target: phone,
          code: otpCode.trim(),
          purpose: "verify_only",
        }),
      });
      const data = (await res.json()) as { verified?: boolean; error?: string };
      if (!res.ok || !data.verified) {
        setError(data.error ?? "Incorrect 4-digit OTP.");
        return;
      }
      setWhatsappVerified(true);
    } catch {
      setError("Network error while verifying OTP.");
    } finally {
      setOtpVerifying(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!whatsappVerified) {
      setError(
        "Please verify your WhatsApp number with the 4-digit OTP first."
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/partner/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantName,
          areaSlug,
          fullAddress,
          phone,
          deliveryTimeMins,
          email,
          password,
        }),
      });

      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not register restaurant.");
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
    <div className="min-h-screen bg-zinc-50 text-zinc-900 lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      {/* Full-Width Compact Header */}
      <header className="shrink-0 border-b border-zinc-200/80 bg-white">
        <div className="flex w-full items-center justify-between px-4 py-2.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center">
            <Image
              src="/khaofox-logo.png"
              alt="Khaofox"
              width={150}
              height={47}
              className="h-8 w-auto object-contain sm:h-9"
            />
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-zinc-500 sm:inline">
              Already registered?{" "}
              <Link
                href="/partner/login"
                className="font-bold text-[#E11D48] hover:underline"
              >
                Log in here
              </Link>
            </span>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-[5px] border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Home</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Full-Width No-Scroll Desktop Form */}
      <main className="flex w-full flex-1 items-center px-3 py-4 sm:px-6 lg:overflow-hidden lg:px-8 lg:py-4">
        <div className="w-full rounded-[5px] border border-zinc-200 bg-white p-5 shadow-xs sm:p-6 lg:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3.5">
            <div>
              <span className="inline-block rounded-[5px] bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-[#E11D48]">
                Partner with Zeelema
              </span>
              <h1 className="mt-1 text-xl font-extrabold tracking-tight text-zinc-900 sm:text-2xl">
                Register your Restaurant
              </h1>
            </div>
            <p className="text-xs text-zinc-500">
              Auto-fetch or type your address &amp; verify WhatsApp OTP to start.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="mt-4 grid gap-5 lg:grid-cols-12"
          >
            {/* Left Column: Kitchen Details & Full Address */}
            <div className="space-y-3.5 lg:col-span-6">
              <div>
                <label
                  htmlFor="reg-name"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Restaurant Name
                </label>
                <div className="relative mt-1">
                  <Store className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="reg-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={150}
                    value={restaurantName}
                    onChange={(e) => setRestaurantName(e.target.value)}
                    placeholder="e.g. Sohawa Spice Kitchen"
                    className="w-full rounded-[5px] border border-zinc-200 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#E11D48]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-area"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    City / Area
                  </label>
                  <div className="relative mt-1">
                    <MapPin className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <select
                      id="reg-area"
                      value={areaSlug}
                      onChange={(e) => setAreaSlug(e.target.value)}
                      className="w-full rounded-[5px] border border-zinc-200 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-[#E11D48]"
                    >
                      <option value="sohawa">Sohawa</option>
                      <option value="gujar-khan">Gujar Khan</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-time"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    Delivery Time (mins)
                  </label>
                  <div className="relative mt-1">
                    <Clock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      id="reg-time"
                      type="number"
                      min={10}
                      max={120}
                      required
                      value={deliveryTimeMins}
                      onChange={(e) =>
                        setDeliveryTimeMins(Number(e.target.value) || 30)
                      }
                      className="w-full rounded-[5px] border border-zinc-200 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#E11D48]"
                    />
                  </div>
                </div>
              </div>

              {/* Full Address with Auto-Fetch Location or Manual Entry */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="reg-address"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    Full Kitchen Address
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoFetchLocation}
                    disabled={locating}
                    className="inline-flex items-center gap-1 rounded-[5px] bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-[#B45309] ring-1 ring-amber-200 transition hover:bg-amber-100 disabled:opacity-50"
                  >
                    <LocateFixed className="h-3.5 w-3.5 text-[#E11D48]" />
                    <span>
                      {locating ? "Fetching..." : "Auto-fetch Location"}
                    </span>
                  </button>
                </div>
                <textarea
                  id="reg-address"
                  required
                  rows={3}
                  minLength={5}
                  maxLength={400}
                  value={fullAddress}
                  onChange={(e) => setFullAddress(e.target.value)}
                  placeholder="Click 'Auto-fetch Location' or type your full shop/street address..."
                  className="mt-1.5 w-full rounded-[5px] border border-zinc-200 px-3.5 py-2 text-sm outline-none focus:border-[#E11D48]"
                />
              </div>
            </div>

            {/* Right Column: WhatsApp OTP (4-box PIN) + Account Credentials + Submit */}
            <div className="flex flex-col justify-between space-y-3.5 lg:col-span-6">
              <div className="space-y-3.5">
                {/* WhatsApp Number + 4-Digit OTP Verification */}
                <div className="rounded-[5px] border border-zinc-200 bg-zinc-50/70 p-3.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="reg-phone"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      WhatsApp Number (OTP Verification)
                    </label>
                    {whatsappVerified && (
                      <span className="inline-flex items-center gap-1 rounded-[5px] bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verified
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex gap-2">
                    <div className="relative flex-1">
                      <MessageCircle className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#16A34A]" />
                      <input
                        id="reg-phone"
                        type="tel"
                        required
                        disabled={whatsappVerified}
                        maxLength={30}
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          setOtpSent(false);
                          setWhatsappVerified(false);
                        }}
                        placeholder="03001234567"
                        className="w-full rounded-[5px] border border-zinc-200 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-[#16A34A] disabled:bg-zinc-100"
                      />
                    </div>

                    {!whatsappVerified && (
                      <button
                        type="button"
                        onClick={() => void handleSendOtp()}
                        disabled={otpSending}
                        className="shrink-0 rounded-[5px] bg-[#16A34A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#15803D] disabled:opacity-50"
                      >
                        {otpSending
                          ? "Sending..."
                          : otpSent
                          ? "Resend OTP"
                          : "Send OTP"}
                      </button>
                    )}
                  </div>

                  {otpSent && !whatsappVerified && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {otpDigits.map((digit, idx) => (
                          <input
                            key={idx}
                            ref={(el) => {
                              otpRefs.current[idx] = el;
                            }}
                            type="text"
                            inputMode="numeric"
                            maxLength={1}
                            aria-label={`OTP digit ${idx + 1}`}
                            value={digit}
                            onChange={(e) => {
                              const val = e.target.value.replace(/\D/g, "").slice(-1);
                              const next: [string, string, string, string] = [
                                ...otpDigits,
                              ];
                              next[idx] = val;
                              setOtpDigits(next);
                              if (val && idx < 3) {
                                otpRefs.current[idx + 1]?.focus();
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Backspace" && !otpDigits[idx] && idx > 0) {
                                otpRefs.current[idx - 1]?.focus();
                              }
                            }}
                            onPaste={(e) => {
                              const pasted = e.clipboardData
                                .getData("text")
                                .replace(/\D/g, "")
                                .slice(0, 4);
                              if (pasted.length === 4) {
                                e.preventDefault();
                                setOtpDigits([
                                  pasted[0],
                                  pasted[1],
                                  pasted[2],
                                  pasted[3],
                                ]);
                                otpRefs.current[3]?.focus();
                              }
                            }}
                            className="h-10 w-10 rounded-[5px] border border-zinc-300 bg-white text-center font-mono text-base font-bold text-zinc-900 outline-none focus:border-[#16A34A]"
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleVerifyOtp()}
                        disabled={otpVerifying || otpCode.length !== 4}
                        className="shrink-0 rounded-[5px] bg-zinc-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-zinc-800 disabled:opacity-50"
                      >
                        {otpVerifying ? "Checking..." : "Verify OTP"}
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      Owner Email
                    </label>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                      <input
                        id="reg-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="owner@restaurant.pk"
                        className="w-full rounded-[5px] border border-zinc-200 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#E11D48]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      Password (min 8 chars)
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                      <input
                        id="reg-password"
                        type="password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-[5px] border border-zinc-200 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#E11D48]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                {error && (
                  <p className="rounded-[5px] bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || !whatsappVerified}
                  className="w-full rounded-[5px] bg-[#E11D48] py-2.5 text-sm font-bold text-white transition hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting
                    ? "Creating Account..."
                    : "Register & Open Admin Dashboard"}
                </button>

                <p className="text-center text-xs text-zinc-500 sm:hidden">
                  Already registered?{" "}
                  <Link
                    href="/partner/login"
                    className="font-bold text-[#E11D48] hover:underline"
                  >
                    Log in here
                  </Link>
                </p>
              </div>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
