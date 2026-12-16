import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const viewport: Viewport = {
  themeColor: "#E11D48",
};

export const metadata: Metadata = {
  applicationName: "Khaofox",
  title: "Khaofox — Dil Se, Ghar Tak | Local Food Marketplace",
  description:
    "Order fresh food from local restaurants on Khaofox with Cash on Delivery.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Khaofox",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/khaofox-favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/khaofox-app-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/khaofox-app-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [
      { url: "/icons/khaofox-apple-180.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <PwaInstallPrompt />
      </body>
    </html>
  );
}
