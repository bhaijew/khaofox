"use client";

import { useState } from "react";
import {
  CheckCircle2,
  FileCheck2,
  Loader2,
  Printer,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";

export interface TaxDeclarationSummary {
  accepted: boolean;
  acceptedAt: string | null;
  ownerName: string | null;
  cnicOrNtn: string | null;
  acceptedIp: string | null;
  version: string;
  restaurantName: string;
  areaName: string;
  phone: string;
  email?: string | null;
  referenceId: string;
}

export const TAX_DECLARATION_CLAUSES = [
  {
    title: "1. Independent Business & Platform Role",
    en: "Chaskbox operates strictly as a digital ordering technology platform connecting local customers with independent restaurants. Chaskbox is not a co-owner, franchisee, employer, or tax agent of the restaurant.",
    ur: "Chaskbox sirf aik online ordering software platform hai jo customer ko aap ki shop se jorta hai. Chaskbox aap ke karobar ka partner ya tax agent nahi hai.",
  },
  {
    title: "2. 100% Owner Tax Responsibility (FBR / PRA / Local Taxes)",
    en: "The Restaurant Owner is solely and exclusively responsible for registering, calculating, collecting, reporting, and paying all applicable Federal, Provincial, and Local taxes in Pakistan — including FBR Income Tax, Provincial Sales Tax on Services (PRA / SRB / KPRA / BRA), Municipal fees, and Food Authority licensing — on all food orders and shop revenue.",
    ur: "Shop ki tamam sales aur aamdani par laagu hone wale tamam sarkari taxes (FBR Income Tax, Provincial Sales Tax / PRA, Food Authority license aur local fees) khud restaurant owner adaa karne ka mukammal zimmedar hoga.",
  },
  {
    title: "3. Direct Payment & Zero Sales Commission",
    en: "Customer payments (Cash on Delivery or direct EasyPaisa / JazzCash transfers to the restaurant) are received directly by the restaurant. Chaskbox does not withhold, collect, or file any sales tax on behalf of the restaurant.",
    ur: "Customer ki tamam payment (Cash on Delivery ya direct EasyPaisa/JazzCash) seedhi restaurant ko milti hai. Chaskbox aap ki taraf se koi sales tax collect ya jama nahi karta.",
  },
  {
    title: "4. Zero Liability & Legal Indemnification",
    en: "The Restaurant Owner agrees that Chaskbox, its founders, and its operators bear zero financial, tax, audit, penalty, or legal liability for any tax notice, assessment, or regulatory dispute relating to the restaurant's business.",
    ur: "Kisi bhi tax notice, fine, audit ya qanooni maslay ki soorat mein Chaskbox ya is ke malikaan par koi zimmedari nahi hogi — tamam qanooni o mali zimmedari shop owner ki hogi.",
  },
] as const;

function formatPktDateTime(iso: string | null): string {
  if (!iso) return "Not signed yet";
  try {
    return new Date(iso).toLocaleString("en-PK", {
      timeZone: "Asia/Karachi",
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function openPrintableTaxReport(record: TaxDeclarationSummary) {
  if (typeof window === "undefined") return;
  const win = window.open("", "_blank", "width=840,height=920");
  if (!win) {
    window.print();
    return;
  }

  const esc = (val: string | null | undefined) =>
    (val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const clausesHtml = TAX_DECLARATION_CLAUSES.map(
    (c) => `
      <div class="clause">
        <h3>${esc(c.title)}</h3>
        <p>${esc(c.en)}</p>
        <p class="ur">${esc(c.ur)}</p>
      </div>
    `
  ).join("");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Chaskbox Tax Responsibility Report - ${esc(record.restaurantName)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #18181b; margin: 0; padding: 28px; background: #fff; }
    .sheet { max-width: 760px; margin: 0 auto; border: 1.5px solid #e4e4e7; border-radius: 14px; padding: 28px 32px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid #E4002B; padding-bottom: 16px; }
    .brand { font-size: 22px; font-weight: 900; color: #E4002B; letter-spacing: -0.02em; }
    .subtitle { font-size: 12px; color: #52525b; margin-top: 2px; }
    .badge { display: inline-block; padding: 5px 12px; border-radius: 999px; font-size: 11px; font-weight: 800; text-transform: uppercase; background: ${record.accepted ? "#dcfce7" : "#fef3c7"}; color: ${record.accepted ? "#166534" : "#92400e"}; }
    h1 { font-size: 18px; margin: 18px 0 6px; font-weight: 800; }
    .meta { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 18px; background: #fafafa; border: 1px solid #e4e4e7; border-radius: 10px; padding: 14px 16px; margin: 14px 0 18px; font-size: 12px; }
    .meta div span { display: block; font-size: 10px; text-transform: uppercase; color: #71717a; font-weight: 700; }
    .meta div strong { font-size: 13px; color: #18181b; }
    .clause { margin-bottom: 12px; padding: 10px 12px; border-left: 3px solid #E4002B; background: #fff9fa; border-radius: 6px; }
    .clause h3 { margin: 0 0 4px; font-size: 13px; font-weight: 800; color: #18181b; }
    .clause p { margin: 0; font-size: 11.5px; line-height: 1.5; color: #3f3f46; }
    .clause p.ur { margin-top: 4px; color: #52525b; font-style: italic; }
    .sig-box { margin-top: 18px; border: 1.5px solid #16a34a; background: #f0fdf4; border-radius: 10px; padding: 14px 16px; font-size: 12px; }
    .sig-box h4 { margin: 0 0 6px; font-size: 13px; color: #166534; }
    .sig-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; }
    .footer { margin-top: 18px; padding-top: 12px; border-top: 1px solid #e4e4e7; font-size: 10.5px; color: #71717a; display: flex; justify-content: space-between; }
    @media print { body { padding: 0; } .sheet { border: none; padding: 12px; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand">CHASKBOX</div>
        <div class="subtitle">Partner Tax Responsibility &amp; Legal Compliance Report</div>
      </div>
      <div style="text-align:right">
        <span class="badge">${record.accepted ? "Digitally Signed & Accepted" : "Pending Acceptance"}</span>
        <div class="subtitle" style="margin-top:6px;">Ref: <strong>${esc(record.referenceId)}</strong> • ${esc(record.version)}</div>
      </div>
    </div>

    <h1>Restaurant Owner Tax Responsibility Declaration</h1>
    <div class="meta">
      <div><span>Restaurant / Shop Name</span><strong>${esc(record.restaurantName)}</strong></div>
      <div><span>City / Area</span><strong>${esc(record.areaName)}</strong></div>
      <div><span>Registered Phone</span><strong>${esc(record.phone)}</strong></div>
      <div><span>Account Email</span><strong>${esc(record.email || "Partner Account")}</strong></div>
    </div>

    ${clausesHtml}

    <div class="sig-box">
      <h4>Digital Acceptance &amp; Audit Proof</h4>
      <div class="sig-grid">
        <div><strong>Owner Legal Name:</strong> ${esc(record.ownerName || "—")}</div>
        <div><strong>CNIC / NTN (Optional):</strong> ${esc(record.cnicOrNtn || "Not Provided")}</div>
        <div><strong>Accepted Date (PKT):</strong> ${esc(formatPktDateTime(record.acceptedAt))}</div>
        <div><strong>Recorded IP Address:</strong> ${esc(record.acceptedIp || "—")}</div>
      </div>
      <p style="margin:8px 0 0; font-size:11px; color:#166534;">
        Status: The authorized restaurant owner digitally confirmed and accepted 100% personal responsibility for paying all applicable shop taxes directly to the relevant government authorities.
      </p>
    </div>

    <div class="footer">
      <span>Generated by Chaskbox Compliance System</span>
      <span>Printed: ${esc(new Date().toLocaleString("en-PK", { timeZone: "Asia/Karachi" }))} PKT</span>
    </div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function PartnerTaxAgreementModal({
  restaurantName,
  areaName,
  phone,
  email,
  onAccepted,
}: {
  restaurantName: string;
  areaName: string;
  phone: string;
  email: string;
  onAccepted: (record: TaxDeclarationSummary) => void;
}) {
  const [ownerName, setOwnerName] = useState("");
  const [cnicOrNtn, setCnicOrNtn] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (ownerName.trim().length < 3) {
      setError("Please enter the restaurant owner's full legal name.");
      return;
    }
    if (!confirmed) {
      setError("Please check the confirmation box to accept tax responsibility.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/partner/tax-agreement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: ownerName.trim(),
          cnicOrNtn: cnicOrNtn.trim(),
          confirmed: true,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        agreement?: TaxDeclarationSummary;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.agreement) {
        setError(data.error ?? "Could not save tax declaration. Please try again.");
        return;
      }
      onAccepted(data.agreement);
    } catch {
      setError("Network error while saving your acceptance. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tax-declaration-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs sm:p-4"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="shrink-0 border-b border-rose-100 bg-rose-50/70 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E4002B] text-white shadow-xs">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <span className="inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-[#E4002B] uppercase">
                Mandatory Owner Tax Compliance • v1.0
              </span>
              <h2
                id="tax-declaration-title"
                className="mt-1 text-base font-extrabold text-zinc-900 sm:text-lg"
              >
                Shop Tax Responsibility Declaration
              </h2>
              <p className="mt-0.5 text-xs text-zinc-600">
                Before managing <strong>{restaurantName}</strong> ({areaName}),
                please review and digitally sign this declaration confirming you
                handle your shop&apos;s own taxes.
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6">
            {/* Restaurant Details Strip */}
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs sm:grid-cols-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-zinc-400 uppercase">
                  Restaurant
                </p>
                <p className="truncate font-bold text-zinc-900">
                  {restaurantName}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-zinc-400 uppercase">
                  Phone
                </p>
                <p className="truncate font-mono font-bold text-zinc-800">
                  {phone}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-zinc-400 uppercase">
                  Account Email
                </p>
                <p className="truncate font-semibold text-zinc-700">{email}</p>
              </div>
            </div>

            {/* Legal Clauses (English + Roman Urdu) */}
            <div className="space-y-2.5">
              {TAX_DECLARATION_CLAUSES.map((clause) => (
                <div
                  key={clause.title}
                  className="rounded-xl border border-zinc-200/90 bg-white p-3"
                >
                  <p className="text-xs font-extrabold text-zinc-900">
                    {clause.title}
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-zinc-600">
                    {clause.en}
                  </p>
                  <p className="mt-1 rounded-lg bg-zinc-50 px-2.5 py-1.5 text-[11px] leading-relaxed font-medium text-zinc-700">
                    {clause.ur}
                  </p>
                </div>
              ))}
            </div>

            {/* Digital Signature Inputs */}
            <div className="grid gap-3 rounded-xl border border-rose-200/70 bg-rose-50/40 p-3.5 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="tax-owner-name"
                  className="block text-xs font-bold text-zinc-800"
                >
                  Shop Owner Full Name (Digital Signature) *
                </label>
                <input
                  id="tax-owner-name"
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="e.g. Muhammad Anees Zafar"
                  className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="tax-owner-cnic"
                  className="block text-xs font-bold text-zinc-800"
                >
                  Owner CNIC or NTN (Optional)
                </label>
                <input
                  id="tax-owner-cnic"
                  type="text"
                  maxLength={30}
                  value={cnicOrNtn}
                  onChange={(e) => setCnicOrNtn(e.target.value)}
                  placeholder="e.g. 37303-1234567-1"
                  className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#E4002B]"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-400 text-[#E4002B] focus:ring-[#E4002B]"
                />
                <span className="text-xs leading-relaxed font-semibold text-zinc-800">
                  I confirm that I am the authorized owner/representative of{" "}
                  <strong>{restaurantName}</strong>, and I accept{" "}
                  <strong>100% sole responsibility</strong> to file and pay all
                  applicable government &amp; local taxes for my shop myself.{" "}
                  <span className="font-normal text-zinc-600">
                    (Main iqrar karta hoon ke main apni shop ka tamam tax khud
                    adaa karunga aur Chaskbox par koi tax zimmedari nahi hogi.)
                  </span>
                </span>
              </label>
            </div>

            {error && (
              <p className="rounded-xl bg-rose-100 px-3 py-2 text-xs font-bold text-rose-800">
                {error}
              </p>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 border-t border-zinc-200 bg-white px-4 py-3 sm:px-6">
            <button
              type="submit"
              disabled={submitting || !confirmed || ownerName.trim().length < 3}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E4002B] px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#C20024] disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Recording Digital Acceptance...</span>
                </>
              ) : (
                <>
                  <FileCheck2 className="h-4 w-4" />
                  <span>Accept &amp; Sign Tax Declaration</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function TaxComplianceReportModal({
  record,
  onClose,
}: {
  record: TaxDeclarationSummary;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tax-report-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-4"
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                record.accepted
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-700"
              }`}
            >
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="tax-report-title"
                className="truncate text-sm font-extrabold text-zinc-900 sm:text-base"
              >
                Tax Compliance Report • {record.restaurantName}
              </h2>
              <p className="text-[11px] text-zinc-500">
                Ref: <strong className="font-mono">{record.referenceId}</strong>{" "}
                • Version {record.version}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close report"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {/* Status Banner */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3.5 ${
              record.accepted
                ? "border-emerald-200 bg-emerald-50/70"
                : "border-amber-200 bg-amber-50/70"
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  record.accepted ? "text-emerald-600" : "text-amber-600"
                }`}
              />
              <span
                className={`text-xs font-extrabold ${
                  record.accepted ? "text-emerald-900" : "text-amber-900"
                }`}
              >
                {record.accepted
                  ? "Digitally Signed & Accepted by Restaurant Owner"
                  : "Pending Owner Acceptance (Will prompt on next Partner login)"}
              </span>
            </div>
            <span className="font-mono text-[11px] font-bold text-zinc-600">
              {formatPktDateTime(record.acceptedAt)}
            </span>
          </div>

          {/* Audit Proof Grid */}
          <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold text-zinc-400 uppercase">
                Restaurant &amp; Area
              </p>
              <p className="font-bold text-zinc-900">
                {record.restaurantName} ({record.areaName})
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-zinc-400 uppercase">
                Registered Phone
              </p>
              <p className="font-mono font-bold text-zinc-900">
                {record.phone}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-zinc-400 uppercase">
                Owner Digital Signature
              </p>
              <p className="font-bold text-zinc-900">
                {record.ownerName || "—"}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-zinc-400 uppercase">
                CNIC / NTN (Optional)
              </p>
              <p className="font-mono font-semibold text-zinc-800">
                {record.cnicOrNtn || "Not Provided"}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-zinc-400 uppercase">
                Signed At (PKT)
              </p>
              <p className="font-semibold text-zinc-800">
                {formatPktDateTime(record.acceptedAt)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-zinc-400 uppercase">
                Recorded IP Address
              </p>
              <p className="font-mono font-semibold text-zinc-800">
                {record.acceptedIp || "—"}
              </p>
            </div>
          </div>

          {/* Clauses */}
          <div className="space-y-2">
            {TAX_DECLARATION_CLAUSES.map((clause) => (
              <div
                key={clause.title}
                className="rounded-xl border border-zinc-200 bg-white p-3"
              >
                <p className="text-xs font-extrabold text-zinc-900">
                  {clause.title}
                </p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-zinc-600">
                  {clause.en}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 italic">
                  {clause.ur}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-zinc-200 bg-white px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => openPrintableTaxReport(record)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E4002B] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#C20024]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print / Save PDF Report</span>
          </button>
        </div>
      </div>
    </div>
  );
}
