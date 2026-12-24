export const SITE_NAME = "Chaskbox";
export const SITE_TAGLINE = "Dil Se, Ghar Tak";
export const DEFAULT_SITE_URL = "https://khaofox.vercel.app";

export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return DEFAULT_SITE_URL;
}

export const SEO_KEYWORDS = [
  "Chaskbox",
  "Chaskbox food delivery",
  "Sohawa food delivery",
  "Gujar Khan food delivery",
  "Dhok Amb food delivery",
  "Jhelum food delivery",
  "Chakwal food delivery",
  "Dina food delivery",
  "order food online Sohawa",
  "order food online Gujar Khan",
  "order food online Dhok Amb",
  "order food online Jhelum",
  "order food online Chakwal",
  "order food online Dina",
  "restaurants in Sohawa",
  "restaurants in Gujar Khan",
  "restaurants in Dhok Amb",
  "restaurants in Jhelum",
  "restaurants in Chakwal",
  "restaurants in Dina",
  "biryani delivery Sohawa",
  "pizza delivery Sohawa",
  "zinger burger Gujar Khan",
  "karahi delivery Gujar Khan",
  "cash on delivery food Pakistan",
  "online food order Pakistan",
];
