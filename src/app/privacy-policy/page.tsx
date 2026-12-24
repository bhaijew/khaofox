import type { Metadata } from "next";
import { InfoPageShell } from "@/components/InfoPageShell";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Chaskbox collects, uses, and protects your order and account information.",
  alternates: { canonical: "/privacy-policy" },
};

export default function PrivacyPolicyPage() {
  return (
    <InfoPageShell
      title="Privacy Policy"
      subtitle="How Chaskbox collects, uses, and protects your information."
    >
      <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 text-sm leading-relaxed text-zinc-600">
        <div>
          <h2 className="text-base font-bold text-zinc-900">
            1. Information We Collect
          </h2>
          <p className="mt-1">
            When you place an order or create an account on Chaskbox, we collect
            your name, phone number, email (optional), delivery address, and
            order details solely to deliver your food and provide order updates.
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold text-zinc-900">
            2. Location Detection
          </h2>
          <p className="mt-1">
            If you allow GPS access, your browser coordinates are used only on
            your device to auto-select your nearest service area (Sohawa,
            Gujar Khan, or Dhok Amb). We do not track or store your continuous background
            location.
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold text-zinc-900">
            3. Security &amp; Cookies
          </h2>
          <p className="mt-1">
            Passwords and verification codes are cryptographically hashed, and
            session cookies are HTTP-only and HMAC-signed.
          </p>
        </div>
      </section>
    </InfoPageShell>
  );
}
