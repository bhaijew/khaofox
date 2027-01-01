import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Poppins } from "next/font/google";
import { LaunchCountdownOverlay } from "@/components/LaunchCountdownOverlay";
import { OfflineGuard } from "@/components/OfflineGuard";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { SitePresenceTracker } from "@/components/SitePresenceTracker";
import { getSiteUrl, SEO_KEYWORDS, SITE_NAME, SITE_TAGLINE } from "@/lib/seo";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const bricolageGrotesque = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  display: "swap",
});

const siteUrl = getSiteUrl();
const defaultTitle = `${SITE_NAME} — Food Delivery in Sohawa, Gujar Khan, Dhok Amb, Jhelum, Chakwal & Dina | ${SITE_TAGLINE}`;
const defaultDescription =
  "Order fresh Pizza, Burgers, Shawarma, Nuggets & Biryani online from top local restaurants in Sohawa, Gujar Khan, Dhok Amb, Jhelum, Chakwal & Dina on Khaofox. Fast local delivery, live order tracking & Cash on Delivery.";

export const viewport: Viewport = {
  themeColor: "#E4002B",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: SITE_NAME,
  title: {
    default: defaultTitle,
    template: `%s | ${SITE_NAME}`,
  },
  description: defaultDescription,
  keywords: SEO_KEYWORDS,
  authors: [{ name: SITE_NAME, url: siteUrl }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "food",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_PK",
    url: siteUrl,
    siteName: SITE_NAME,
    title: defaultTitle,
    description: defaultDescription,
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: `${SITE_NAME} — ${SITE_TAGLINE} | Food Delivery in Sohawa, Gujar Khan & Dhok Amb`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: defaultTitle,
    description: defaultDescription,
    images: ["/og-image.jpg"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: SITE_NAME,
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

const jsonLdGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: SITE_NAME,
      url: siteUrl,
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl}/icons/khaofox-app-512.png`,
        width: 512,
        height: 512,
      },
      slogan: SITE_TAGLINE,
      areaServed: [
        { "@type": "City", name: "Sohawa" },
        { "@type": "City", name: "Gujar Khan" },
        { "@type": "Place", name: "Dhok Amb" },
        { "@type": "City", name: "Jhelum" },
        { "@type": "City", name: "Chakwal" },
        { "@type": "City", name: "Dina" },
      ],
    },
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      url: siteUrl,
      name: SITE_NAME,
      description: defaultDescription,
      publisher: { "@id": `${siteUrl}/#organization` },
      inLanguage: ["en-PK", "ur-PK"],
    },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${bricolageGrotesque.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdGraph) }}
        />
        <OfflineGuard />
        <LaunchCountdownOverlay />
        {children}
        <SitePresenceTracker />
        <PwaInstallPrompt />
      </body>
    </html>
  );
}
