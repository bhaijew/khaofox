"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Loader2,
  Mail,
  MessageCircle,
  Printer,
  ShieldCheck,
} from "lucide-react";
import {
  openPrintableTaxReport,
  TaxComplianceReportModal,
  type TaxDeclarationSummary,
} from "@/components/PartnerTaxDeclaration";

interface PartnerAccountPanelProps {
  initialEmail: string;
  restaurantName: string;
  taxDeclaration?: TaxDeclarationSummary;
  onEmailUpdated?: (nextEmail: string) => void;
}

export function PartnerAccountPanel({
  initialEmail,
  restaurantName,
  taxDeclaration,
  onEmailUpdated,
}: PartnerAccountPanelProps) {
  const [showTaxReport, setShowTaxReport] = useState(false);
  const [currentEmail, setCurrentEmail] = useState(initialEmail);
  const [maskedPhone, setMaskedPhone] = useState("");
  const [hasPhone, setHasPhone] = useState(true);
  const [loadingAccount, setLoadingAccount] = useState(true);

  // WhatsApp OTP state
  const [sendingOtp, setSendingOtp] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpCode, setOtpCode] = useState("");

  // Form fields
  const [newEmail, setNewEmail] = useState(initialEmail);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/partner/account", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            account?: {
              email: string;
              restaurantName: string;
              maskedPhone: string;
              hasPhone: boolean;
            };
          } | null
        ) => {
          if (!active || !data?.account) return;
          setCurrentEmail(data.account.email);
          setNewEmail(data.account.email);
          setMaskedPhone(data.account.maskedPhone);
          setHasPhone(data.account.hasPhone);
        }
      )
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingAccount(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resendCooldown]);

  async function handleSendOtp() {
    setError(null);
    setSuccessNotice(null);
    setSendingOtp(true);
    try {
      const res = await fetch("/api/partner/account/otp", { method: "POST" });
      const data = (await res.json()) as {
        ok?: boolean;
        maskedPhone?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not send WhatsApp OTP.");
        return;
      }
      if (data.maskedPhone) setMaskedPhone(data.maskedPhone);
      setOtpSent(true);
      setResendCooldown(60);
      setSuccessNotice(
        `4-digit verification OTP sent to your registered WhatsApp (${
          data.maskedPhone || maskedPhone
        }).`
      );
    } catch {
      setError("Network error while sending WhatsApp OTP.");
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessNotice(null);

    const trimmedEmail = newEmail.trim().toLowerCase();
    const emailChanged =
      trimmedEmail.length > 0 && trimmedEmail !== currentEmail.toLowerCase();
    const passwordChanged = newPassword.length > 0;

    if (!emailChanged && !passwordChanged) {
      setError("Please change your email or enter a new password first.");
      return;
    }

    if (passwordChanged) {
      if (newPassword.length < 8) {
        setError("New password must be at least 8 characters long.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setError("New password and confirm password do not match.");
        return;
      }
    }

    if (!/^\d{4}$/.test(otpCode.trim())) {
      setError("Please click 'Send WhatsApp OTP' and enter the 4-digit code.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/partner/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          otpCode: otpCode.trim(),
          newEmail: emailChanged ? trimmedEmail : undefined,
          newPassword: passwordChanged ? newPassword : undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        email?: string;
        emailChanged?: boolean;
        passwordChanged?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not update account settings.");
        return;
      }

      if (data.email) {
        setCurrentEmail(data.email);
        setNewEmail(data.email);
        onEmailUpdated?.(data.email);
      }
      setOtpCode("");
      setOtpSent(false);
      setNewPassword("");
      setConfirmPassword("");

      const parts: string[] = [];
      if (data.emailChanged) parts.push("Login Email");
      if (data.passwordChanged) parts.push("Password");
      setSuccessNotice(
        `${parts.join(" & ")} updated successfully! A confirmation alert has also been sent to your WhatsApp.`
      );
    } catch {
      setError("Network error while updating account.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      {/* Header Card */}
      <div className="rounded-[5px] border border-zinc-200 bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[5px] bg-rose-50 text-[#E11D48]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-extrabold text-zinc-900">
              Partner Account &amp; Security
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Update login email or password for <strong>{restaurantName}</strong>{" "}
              with automatic 4-digit WhatsApp OTP verification.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          <div className="rounded-[5px] border border-zinc-200 bg-zinc-50 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">
              Current Login Email
            </p>
            <p className="mt-0.5 truncate text-xs font-extrabold text-zinc-900">
              {currentEmail}
            </p>
          </div>
          <div className="rounded-[5px] border border-emerald-200 bg-emerald-50/70 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
              Verified WhatsApp Number
            </p>
            <p className="mt-0.5 truncate text-xs font-extrabold text-emerald-950">
              {loadingAccount
                ? "Loading..."
                : hasPhone && maskedPhone
                ? maskedPhone
                : "No WhatsApp linked"}
            </p>
          </div>
        </div>
      </div>

      {/* Step 1: WhatsApp OTP Automation Box */}
      <div className="rounded-[5px] border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-xs font-extrabold text-emerald-950 sm:text-sm">
                Step 1: Verify via WhatsApp OTP
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-800">
                We&apos;ll send a 4-digit security code directly to your
                restaurant&apos;s WhatsApp number before saving changes.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={sendingOtp || resendCooldown > 0 || !hasPhone}
            onClick={() => void handleSendOtp()}
            className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-[5px] bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-emerald-700 disabled:opacity-50 sm:w-auto"
          >
            {sendingOtp ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <MessageCircle className="h-3.5 w-3.5" />
            )}
            <span>
              {sendingOtp
                ? "Sending OTP..."
                : resendCooldown > 0
                ? `Resend in ${resendCooldown}s`
                : otpSent
                ? "Resend WhatsApp OTP"
                : "Send WhatsApp OTP"}
            </span>
          </button>
        </div>
      </div>

      {/* Step 2: Email & Password Update Form */}
      <form
        onSubmit={handleSaveAccount}
        className="space-y-4 rounded-[5px] border border-zinc-200 bg-white p-4 shadow-2xs sm:p-5"
      >
        <p className="text-xs font-extrabold uppercase tracking-wide text-zinc-500">
          Step 2: Enter OTP &amp; New Credentials
        </p>

        {/* 4-Digit WhatsApp OTP */}
        <div>
          <label
            htmlFor="partner-acct-otp"
            className="block text-xs font-bold text-zinc-700"
          >
            4-Digit WhatsApp OTP Code
          </label>
          <input
            id="partner-acct-otp"
            type="text"
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            required
            value={otpCode}
            onChange={(e) =>
              setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 4))
            }
            placeholder="Enter 4-digit code from WhatsApp"
            className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2.5 text-sm font-extrabold tracking-[0.35em] text-zinc-900 outline-none focus:border-[#E11D48] sm:max-w-xs"
          />
        </div>

        {/* New Login Email */}
        <div>
          <label
            htmlFor="partner-acct-email"
            className="flex items-center gap-1.5 text-xs font-bold text-zinc-700"
          >
            <Mail className="h-3.5 w-3.5 text-zinc-400" />
            <span>Login Email Address</span>
          </label>
          <input
            id="partner-acct-email"
            type="email"
            required
            maxLength={255}
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="kitchen@example.com"
            className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-[#E11D48]"
          />
          <p className="mt-1 text-[11px] text-zinc-400">
            Leave unchanged if you only want to update your password.
          </p>
        </div>

        {/* New Password + Confirm */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="partner-acct-password"
              className="flex items-center gap-1.5 text-xs font-bold text-zinc-700"
            >
              <KeyRound className="h-3.5 w-3.5 text-zinc-400" />
              <span>New Password (Optional)</span>
            </label>
            <div className="relative mt-1">
              <input
                id="partner-acct-password"
                type={showPassword ? "text" : "password"}
                minLength={8}
                maxLength={200}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="w-full rounded-[5px] border border-zinc-200 py-2 pr-9 pl-3 text-sm text-zinc-900 outline-none focus:border-[#E11D48]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="partner-acct-confirm"
              className="block text-xs font-bold text-zinc-700"
            >
              Confirm New Password
            </label>
            <input
              id="partner-acct-confirm"
              type={showPassword ? "text" : "password"}
              minLength={8}
              maxLength={200}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="mt-1 w-full rounded-[5px] border border-zinc-200 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-[#E11D48]"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-[5px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {successNotice && (
          <div className="flex items-start gap-2 rounded-[5px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successNotice}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving || !hasPhone}
          className="inline-flex w-full items-center justify-center gap-2 rounded-[5px] bg-[#E11D48] py-2.5 text-sm font-extrabold text-white transition hover:bg-[#BE123C] disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}
          <span>{saving ? "Verifying & Saving..." : "Verify OTP & Save Account"}</span>
        </button>
      </form>

      {/* Signed Shop Tax Responsibility Compliance Report Card */}
      {taxDeclaration && (
        <div className="rounded-[5px] border border-zinc-200 bg-white p-4 shadow-2xs sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <span
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] ${
                  taxDeclaration.accepted
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                <FileCheck2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-extrabold text-zinc-900">
                    Shop Tax Responsibility Report
                  </h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                      taxDeclaration.accepted
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {taxDeclaration.accepted ? "Signed" : "Pending"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-zinc-600">
                  {taxDeclaration.accepted
                    ? `Digitally signed by ${taxDeclaration.ownerName ?? "Owner"} • Ref ${taxDeclaration.referenceId}`
                    : "Owner tax declaration pending acceptance."}
                </p>
              </div>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <button
                type="button"
                onClick={() => setShowTaxReport(true)}
                className="flex-1 rounded-[5px] border border-zinc-200 bg-white px-3 py-2 text-xs font-bold text-zinc-800 transition hover:bg-zinc-50 sm:flex-initial"
              >
                View Report
              </button>
              <button
                type="button"
                onClick={() => openPrintableTaxReport(taxDeclaration)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[5px] bg-zinc-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-zinc-800 sm:flex-initial"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print / PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showTaxReport && taxDeclaration && (
        <TaxComplianceReportModal
          record={taxDeclaration}
          onClose={() => setShowTaxReport(false)}
        />
      )}
    </section>
  );
}
