import type { Metadata } from "next";
import Link from "next/link";
import { InfoPageShell } from "@/components/InfoPageShell";

export const metadata: Metadata = {
  title: "About Chaskbox — Local Food Delivery in Sohawa, Gujar Khan & Dhok Amb",
  description:
    "Learn about Chaskbox (Dil Se, Ghar Tak) — connecting food lovers in Sohawa, Gujar Khan & Dhok Amb directly with top local restaurants with Cash on Delivery.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <InfoPageShell
      title="About Chaskbox"
      subtitle="Dil Se, Ghar Tak — Built for local restaurants and food lovers in Sohawa, Gujar Khan & Dhok Amb."
    >
      <section className="rounded-2xl border border-zinc-200 bg-white p-6">
        <h2 className="text-lg font-bold text-zinc-900">Our Story</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600">
          Chaskbox is a local food marketplace built to
          connect hungry customers in smaller Pakistani cities — starting with
          Sohawa, Gujar Khan, and Dhok Amb — directly with their favorite neighborhood
          restaurants, BBQ spots, Karahi kitchens, and fast-food cafes.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200 bg-white p-6">
          <h3 className="text-base font-bold text-zinc-900">
            For Customers
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600">
            Discover local kitchens near you, customize dishes with toppings and
            sauces, apply restaurant promo codes, track orders live, and pay
            Cash on Delivery or pick up directly.
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-6">
          <h3 className="text-base font-bold text-zinc-900">
            For Restaurant Partners
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600">
            Get your own digital storefront, live kitchen order dashboard with
            sound alerts, menu &amp; deal management, and 2 months free to grow
            your local orders without heavy commissions.
          </p>
          <Link
            href="/partner/register"
            className="mt-3 inline-block text-xs font-bold text-[#E4002B] hover:underline"
          >
            Register your restaurant →
          </Link>
        </div>
      </section>
    </InfoPageShell>
  );
}
