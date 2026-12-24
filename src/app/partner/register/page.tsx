"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Store,
} from "lucide-react";
import { LocationPickerMap } from "@/components/LocationPickerMap";

export default function PartnerRegisterPage() {
  const router = useRouter();
  const [restaurantName, setRestaurantName] = useState("");
  const [areaSlug, setAreaSlug] = useState("sohawa");
  const [fullAddress, setFullAddress] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);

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
          latitude,
          longitude,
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
    <div className="min-h-screen bg-zinc-50 text-zinc-900 flex flex-col">
      {/* Full-Width Compact Header */}
      <header className="shrink-0 border-b border-zinc-200/80 bg-white">
        <div className="flex w-full items-center justify-between px-4 py-2.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center">
            <Image
              src="/chaskbox-logo.png"
              alt="Chaskbox"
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
                className="font-bold text-[#E4002B] hover:underline"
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

      {/* Main Registration Form */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-3 py-5 sm:px-6 lg:px-8">
        <div className="w-full rounded-[5px] border border-zinc-200 bg-white p-5 shadow-xs sm:p-6 lg:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3.5">
            <div>
              <span className="inline-block rounded-[5px] bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-[#E4002B]">
                Partner with Chaskbox
              </span>
              <h1 className="mt-1 text-xl font-extrabold tracking-tight text-zinc-900 sm:text-2xl">
                Register your Restaurant
              </h1>
            </div>
            <p className="text-xs text-zinc-500">
              Pin your live GPS location on the map &amp; verify WhatsApp OTP to start.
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
                    className="w-full rounded-[5px] border border-zinc-200 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#E4002B]"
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
                      className="w-full rounded-[5px] border border-zinc-200 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-[#E4002B]"
                    >
                      <option value="sohawa">Sohawa</option>
                      <option value="gujar-khan">Gujar Khan</option>
                      <option value="dhok-amb">Dhok Amb</option>
                      <option value="jhelum">Jhelum</option>
                      <option value="chakwal">Chakwal</option>
                      <option value="dina">Dina</option>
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
                      className="w-full rounded-[5px] border border-zinc-200 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#E4002B]"
                    />
                  </div>
                </div>
              </div>

              {/* Interactive Live GPS Map Picker + Full Address */}
              <div className="space-y-2.5 rounded-[5px] border border-zinc-200 bg-zinc-50/70 p-3">
                <label
                  htmlFor="reg-address"
                  className="block text-xs font-bold text-zinc-800"
                >
                  Restaurant Live Location &amp; Full Address
                </label>

                <LocationPickerMap
                  areaSlug={areaSlug}
                  latitude={latitude}
                  longitude={longitude}
                  onLocationChange={(loc) => {
                    setLatitude(loc.latitude);
                    setLongitude(loc.longitude);
                    if (loc.address) {
                      setFullAddress(loc.address);
                    }
                    if (
                      loc.areaSlug &&
                      [
                        "sohawa",
                        "gujar-khan",
                        "dhok-amb",
                        "jhelum",
                        "chakwal",
                        "dina",
                      ].includes(loc.areaSlug)
                    ) {
                      setAreaSlug(loc.areaSlug);
                    }
                  }}
                />

                <textarea
                  id="reg-address"
                  required
                  rows={2}
                  minLength={5}
                  maxLength={400}
                  value={fullAddress}
                  onChange={(e) => setFullAddress(e.target.value)}
                  placeholder="Tap 'Fetch Live Location' or pin on map — you can also edit street/shop details here..."
                  className="w-full rounded-[5px] border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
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
                        className="w-full rounded-[5px] border border-zinc-200 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#E4002B]"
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
                        className="w-full rounded-[5px] border border-zinc-200 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#E4002B]"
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

                <p className="rounded-[5px] border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                  <strong>Tax Responsibility Notice:</strong> Right after
                  account creation, the shop owner will digitally sign the{" "}
                  <strong>Shop Tax Responsibility Declaration</strong> inside
                  the Partner Dashboard confirming that the restaurant owner
                  handles and pays all shop taxes directly.
                </p>

                <button
                  type="submit"
                  disabled={submitting || !whatsappVerified}
                  className="w-full rounded-[5px] bg-[#E4002B] py-2.5 text-sm font-bold text-white transition hover:bg-[#C20024] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting
                    ? "Creating Account..."
                    : "Register & Open Admin Dashboard"}
                </button>

                <p className="text-center text-xs text-zinc-500 sm:hidden">
                  Already registered?{" "}
                  <Link
                    href="/partner/login"
                    className="font-bold text-[#E4002B] hover:underline"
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
