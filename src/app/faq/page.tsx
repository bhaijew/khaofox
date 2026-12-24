import type { Metadata } from "next";
import { InfoPageShell } from "@/components/InfoPageShell";

export const metadata: Metadata = {
  title: "Frequently Asked Questions (FAQ)",
  description:
    "Find answers about Cash on Delivery, Sohawa, Gujar Khan & Dhok Amb delivery areas, live order tracking, and restaurant partner registration on Chaskbox.",
  alternates: { canonical: "/faq" },
};

const FAQS = [
  {
    q: "How do I pay for my order on Chaskbox?",
    a: "All orders on Chaskbox support Cash on Delivery (COD) — pay directly to the restaurant's rider when your food arrives, or pay at the counter for Self-Pickup.",
  },
  {
    q: "Which cities are currently available?",
    a: "Chaskbox is currently live in Sohawa, Gujar Khan, and Dhok Amb, with automatic location detection or manual area selection in the top bar.",
  },
  {
    q: "How can I track my order?",
    a: "After placing an order, you receive an order code (e.g. ZLM-1234). Visit the Track Order page and enter your order code and phone number to see live status updates.",
  },
  {
    q: "How do restaurants join Chaskbox?",
    a: "Restaurant owners can register via Partner Register, verify their WhatsApp number, and get approved by Super Admin with a 2-month free trial.",
  },
  {
    q: "How do Promo / Coupon codes work?",
    a: "Enter any active restaurant promo code in your cart before placing the order and click Apply to receive the discount automatically.",
  },
];

export default function FaqPage() {
  return (
    <InfoPageShell
      title="Frequently Asked Questions"
      subtitle="Quick answers for Chaskbox customers and restaurant partners."
    >
      <div className="space-y-3">
        {FAQS.map((item) => (
          <div
            key={item.q}
            className="rounded-2xl border border-zinc-200 bg-white p-5"
          >
            <h2 className="text-sm font-bold text-zinc-900 sm:text-base">
              {item.q}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
              {item.a}
            </p>
          </div>
        ))}
      </div>
    </InfoPageShell>
  );
}
