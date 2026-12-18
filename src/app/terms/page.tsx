import type { Metadata } from "next";
import { InfoPageShell } from "@/components/InfoPageShell";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "Terms and conditions for ordering food or operating a restaurant storefront on Khaofox.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <InfoPageShell
      title="Terms & Conditions"
      subtitle="Rules and guidelines for using Khaofox as a customer or restaurant partner."
    >
      <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 text-sm leading-relaxed text-zinc-600">
        <div>
          <h2 className="text-base font-bold text-zinc-900">
            1. Marketplace &amp; Delivery
          </h2>
          <p className="mt-1">
            Khaofox connects customers with independent local restaurants in
            Sohawa, Gujar Khan, and Dhok Amb. Each restaurant prepares and self-delivers
            its own orders, with Cash on Delivery or Self-Pickup.
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold text-zinc-900">
            2. Orders &amp; Pricing
          </h2>
          <p className="mt-1">
            Menu prices, delivery fees, minimum order thresholds, and promo
            codes are set by each participating restaurant and verified at
            checkout before order confirmation.
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold text-zinc-900">
            3. Partner Trial &amp; Plans
          </h2>
          <p className="mt-1">
            New restaurants receive a 2-month free trial upon approval. Standard
            monthly listing and optional location-based Sponsor Ads are managed
            inside the Partner Dashboard.
          </p>
        </div>
      </section>
    </InfoPageShell>
  );
}
