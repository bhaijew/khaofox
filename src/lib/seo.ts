export const SITE_NAME = "Khaofox";
export const SITE_TAGLINE = "Dil Se, Ghar Tak";
export const DEFAULT_SITE_URL = "https://www.khaofox.com";

export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return DEFAULT_SITE_URL;
}

export const SEO_KEYWORDS = [
  "Khaofox",
  "khaofox.com",
  "Khaofox food delivery",
  "Khaofox Pakistan",
  "Khaofox app",
  "Sohawa food delivery",
  "Dhok Amb food delivery",
  "Gujar Khan food delivery",
  "Jhelum food delivery",
  "Chakwal food delivery",
  "Dina food delivery",
  "Bhatti Mor Dhok Amb food",
  "order food online Sohawa",
  "order food online Dhok Amb",
  "order food online Gujar Khan",
  "order food online Jhelum",
  "order food online Chakwal",
  "order food online Dina",
  "restaurants in Sohawa",
  "restaurants in Dhok Amb",
  "restaurants in Gujar Khan",
  "restaurants in Jhelum",
  "restaurants in Chakwal",
  "restaurants in Dina",
  "Pizzaa Hotline Dhok Amb",
  "Cheezy Bites Sohawa",
  "Mamu Pizza Dhok Amb",
  "Bella Vita Dhok Amb",
  "pizza delivery Sohawa",
  "pizza delivery Dhok Amb",
  "crown crust pizza Dhok Amb",
  "zinger burger Sohawa",
  "zinger burger Gujar Khan",
  "shawarma delivery Sohawa",
  "loaded fries Dhok Amb",
  "biryani delivery Sohawa",
  "karahi delivery Gujar Khan",
  "midnight pizza deals Sohawa",
  "family pizza deals Dhok Amb",
  "free home delivery food",
  "cash on delivery food Pakistan",
  "online food order Pakistan",
];
