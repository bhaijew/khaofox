import type { Metadata } from "next";
import { Mail, MapPin, MessageCircle } from "lucide-react";
import { InfoPageShell } from "@/components/InfoPageShell";

export const metadata: Metadata = {
  title: "Contact Chaskbox — Order Support & Restaurant Onboarding",
  description:
    "Contact Chaskbox for order support or register your restaurant in Sohawa, Gujar Khan & Dhok Amb on our local food delivery marketplace.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <InfoPageShell
      title="Contact Us"
      subtitle="Need help with an order or want to onboard your restaurant in Sohawa, Gujar Khan, or Dhok Amb?"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <MessageCircle className="h-6 w-6 text-[#E4002B]" />
          <h2 className="mt-3 text-sm font-bold text-zinc-900">
            WhatsApp Support
          </h2>
          <p className="mt-1 text-xs text-zinc-600">
            Quick support for customers &amp; restaurant partners.
          </p>
          <p className="mt-2 text-sm font-extrabold text-zinc-900">
            @chaskbox
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <Mail className="h-6 w-6 text-[#E4002B]" />
          <h2 className="mt-3 text-sm font-bold text-zinc-900">Email</h2>
          <p className="mt-1 text-xs text-zinc-600">
            Partner inquiries, feedback &amp; account support.
          </p>
          <p className="mt-2 text-sm font-extrabold text-zinc-900">
            support@chaskbox.com
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <MapPin className="h-6 w-6 text-[#E4002B]" />
          <h2 className="mt-3 text-sm font-bold text-zinc-900">Service Areas</h2>
          <p className="mt-1 text-xs text-zinc-600">
            Currently serving local neighborhoods in:
          </p>
          <p className="mt-2 text-sm font-extrabold text-zinc-900">
            Sohawa, Gujar Khan &amp; Dhok Amb
          </p>
        </div>
      </div>
    </InfoPageShell>
  );
}
