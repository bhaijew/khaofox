import { haversineKm } from "@/lib/delivery-pricing";

export interface DhokAmbVillage {
  id: string;
  name: string;
  feePkr: number;
  distanceKm: number;
  lat: number;
  lng: number;
}

export const DHOK_AMB_VILLAGES: DhokAmbVillage[] = [
  // FREE (Rs. 0) — Dhok Amb
  { id: "dhok-amb", name: "Dhok Amb", feePkr: 0, distanceKm: 0, lat: 33.09898, lng: 73.288668 },
  { id: "bhatti-mor", name: "Bhatti Mor (Dhok Amb)", feePkr: 0, distanceKm: 0.2, lat: 33.0998, lng: 73.2934 },

  // Rs. 50 — Nearby Villages & 5 Fixed Rs. 50 Villages
  { id: "muhri-rajgaan", name: "Muhri Rajgaan", feePkr: 50, distanceKm: 0.37, lat: 33.1015, lng: 73.2912 },
  { id: "khengar-mamdal", name: "Khengar Mamdal", feePkr: 50, distanceKm: 2.08, lat: 33.112, lng: 73.272 },
  { id: "chaktraida", name: "Chaktraida", feePkr: 50, distanceKm: 2.5, lat: 33.085, lng: 73.305 },
  { id: "rafiyal", name: "Rafiyal / Afiyal", feePkr: 50, distanceKm: 2.5, lat: 33.115, lng: 73.308 },
  { id: "mohra-thakran", name: "Mohra Thakran", feePkr: 50, distanceKm: 2.51, lat: 33.118, lng: 73.275 },
  { id: "dhoke-baba-juma", name: "Dhoke Baba Juma", feePkr: 50, distanceKm: 2.51, lat: 33.08, lng: 73.274 },
  { id: "pind-rakh-dani", name: "Pind Rakh Dani", feePkr: 50, distanceKm: 2.53, lat: 33.12, lng: 73.298 },
  { id: "mohra-mari", name: "Mohra Mari", feePkr: 50, distanceKm: 2.8, lat: 33.082, lng: 73.268 },
  { id: "kharali-bangial", name: "Kharali Bangial", feePkr: 50, distanceKm: 2.89, lat: 33.076, lng: 73.302 },
  { id: "dhoke-baba-wazir", name: "Dhoke Baba Wazir", feePkr: 50, distanceKm: 2.94, lat: 33.123, lng: 73.276 },
  { id: "kharali-khinger", name: "Kharali Khinger", feePkr: 50, distanceKm: 2.95, lat: 33.074, lng: 73.296 },
  { id: "surghdan", name: "Surghdan / Surkhatan", feePkr: 50, distanceKm: 5.17, lat: 33.063, lng: 73.252 },

  // Rs. 150 — 3.5 to 5 km Villages
  { id: "mohra-pind", name: "Mohra Pind", feePkr: 150, distanceKm: 3.51, lat: 33.128, lng: 73.275 },
  { id: "dhoke-mekan", name: "Dhoke Mekan", feePkr: 150, distanceKm: 4.09, lat: 33.066, lng: 73.269 },
  { id: "dhoke-ghulam-ali", name: "Dhoke Ghulam Ali", feePkr: 150, distanceKm: 4.23, lat: 33.133, lng: 73.27 },
  { id: "shah-safeer", name: "Shah Safeer", feePkr: 150, distanceKm: 4.28, lat: 33.06185, lng: 73.30078 },
  { id: "jandot", name: "Jandot", feePkr: 150, distanceKm: 4.3, lat: 33.061, lng: 73.302 },
  { id: "dhok-qazian", name: "Dhok Qazian", feePkr: 150, distanceKm: 4.4, lat: 33.06, lng: 73.297 },
  { id: "miana-mohra", name: "Miana Mohra", feePkr: 150, distanceKm: 4.45, lat: 33.06067, lng: 73.29868 },
  { id: "pakhral", name: "Pakhral", feePkr: 150, distanceKm: 4.51, lat: 33.136, lng: 73.307 },
  { id: "jarmote-kalan", name: "Jarmote Kalan", feePkr: 150, distanceKm: 4.52, lat: 33.064, lng: 73.262 },
  { id: "sugial", name: "Sugial", feePkr: 150, distanceKm: 4.54, lat: 33.134, lng: 73.314 },
  { id: "kauntrila", name: "Kauntrila", feePkr: 150, distanceKm: 4.58, lat: 33.139, lng: 73.296 },
  { id: "dhoke-mahir", name: "Dhoke Mahir", feePkr: 150, distanceKm: 4.74, lat: 33.062, lng: 73.315 },
  { id: "geggi-syedan", name: "Geggi Syedan", feePkr: 150, distanceKm: 4.96, lat: 33.142, lng: 73.276 },
  { id: "khraali", name: "Khraali", feePkr: 150, distanceKm: 4.98, lat: 33.056, lng: 73.304 },

  // Rs. 200 — 5 to 6 km Villages
  { id: "karsaal", name: "Karsaal", feePkr: 200, distanceKm: 5.1, lat: 33.144, lng: 73.28 },
  { id: "kohli-hameed", name: "Kohli Hameed", feePkr: 200, distanceKm: 5.22, lat: 33.054, lng: 73.308 },
  { id: "mohra-burj", name: "Mohra Burj", feePkr: 200, distanceKm: 5.22, lat: 33.143, lng: 73.307 },
  { id: "miana-sahtal", name: "Miana Sahtal", feePkr: 200, distanceKm: 5.26, lat: 33.055, lng: 73.268 },
  { id: "garmala", name: "Garmala", feePkr: 200, distanceKm: 5.56, lat: 33.146, lng: 73.268 },
  { id: "dhok-bhari", name: "Dhok Bhari", feePkr: 200, distanceKm: 5.67, lat: 33.052, lng: 73.265 },
  { id: "dora-badhal", name: "Dora Badhal", feePkr: 200, distanceKm: 5.8, lat: 33.148, lng: 73.311 },
];

export const SOHAWA_VILLAGES: DhokAmbVillage[] = [
  // FREE (Rs. 0) — Sohawa & within 2 km
  { id: "sohawa-town", name: "Sohawa (Town / Main Bazar)", feePkr: 0, distanceKm: 1.51, lat: 33.1333, lng: 73.4167 },
  { id: "dhok-alif", name: "Dhok Alif", feePkr: 0, distanceKm: 0.96, lat: 33.142, lng: 73.395 },
  { id: "zinda-shahmadar", name: "Zinda Shahmadar", feePkr: 0, distanceKm: 1.13, lat: 33.127, lng: 73.409 },
  { id: "khabal-awan", name: "Khabal Awan", feePkr: 0, distanceKm: 1.29, lat: 33.146, lng: 73.408 },
  { id: "dhok-piran", name: "Dhok Piran", feePkr: 0, distanceKm: 1.48, lat: 33.124, lng: 73.395 },
  { id: "dhok-ara", name: "Dhok Ara", feePkr: 0, distanceKm: 1.59, lat: 33.149, lng: 73.396 },

  // Rs. 80 — 2 to 4 km around Sohawa
  { id: "islam-nagar", name: "Islam Nagar", feePkr: 80, distanceKm: 2.06, lat: 33.122, lng: 73.418 },
  { id: "dhok-chaudhrian", name: "Dhok Chaudhrian", feePkr: 80, distanceKm: 2.32, lat: 33.154, lng: 73.414 },
  { id: "tandoi", name: "Tandoi", feePkr: 80, distanceKm: 2.35, lat: 33.118, lng: 73.389 },
  { id: "sohawa-village", name: "Sohawa Village", feePkr: 80, distanceKm: 2.48, lat: 33.129, lng: 73.428 },
  { id: "rajgan", name: "Rajgan", feePkr: 80, distanceKm: 2.71, lat: 33.158, lng: 73.392 },
  { id: "rakha", name: "Rakha", feePkr: 80, distanceKm: 2.81, lat: 33.115, lng: 73.42 },
  { id: "new-khair-abad", name: "New Khair Abad", feePkr: 80, distanceKm: 2.91, lat: 33.159, lng: 73.418 },
  { id: "mohri-kathreel", name: "Mohri Kathreel", feePkr: 80, distanceKm: 2.95, lat: 33.111, lng: 73.392 },
  { id: "dhoke-mughlan", name: "Dhoke Mughlan", feePkr: 80, distanceKm: 3.11, lat: 33.162, lng: 73.39 },
  { id: "pind-mattay-khan", name: "Pind Mattay Khan", feePkr: 80, distanceKm: 3.37, lat: 33.108, lng: 73.418 },

  // Rs. 150 — Above 4 km (4 to 7 km around Sohawa)
  { id: "mohri-barsal", name: "Mohri Barsal", feePkr: 150, distanceKm: 4.44, lat: 33.172, lng: 73.382 },
  { id: "dhok-mada", name: "Dhok Mada", feePkr: 150, distanceKm: 4.69, lat: 33.098, lng: 73.381 },
  { id: "tandaal", name: "Tandaal", feePkr: 150, distanceKm: 4.93, lat: 33.175, lng: 73.425 },
  { id: "dewan-e-hazoori", name: "Dewan e Hazoori", feePkr: 150, distanceKm: 5.19, lat: 33.092, lng: 73.421 },
  { id: "dhok-baba-mal", name: "Dhok Baba Mal", feePkr: 150, distanceKm: 5.26, lat: 33.179, lng: 73.378 },
  { id: "dara-kayal", name: "Dara Kayal", feePkr: 150, distanceKm: 5.81, lat: 33.089, lng: 73.372 },
  { id: "dhok-bhari-shw", name: "Dhok Bhari", feePkr: 150, distanceKm: 5.82, lat: 33.085, lng: 73.385 },
  { id: "dongi", name: "Dongi", feePkr: 150, distanceKm: 6.21, lat: 33.186, lng: 73.432 },
  { id: "sahal-khinger", name: "Sahal Khinger", feePkr: 150, distanceKm: 6.25, lat: 33.082, lng: 73.424 },
  { id: "bakralah", name: "Bakralah", feePkr: 150, distanceKm: 6.28, lat: 33.187, lng: 73.375 },
  { id: "akrila", name: "Akrila", feePkr: 150, distanceKm: 6.44, lat: 33.079, lng: 73.385 },
  { id: "mohra-burj-shw", name: "Mohra Burj", feePkr: 150, distanceKm: 6.58, lat: 33.19, lng: 73.432 },
  { id: "miani-bala", name: "Miani Bala", feePkr: 150, distanceKm: 6.9, lat: 33.076, lng: 73.422 },
];

export function getVillagesForRestaurant(slug: string): DhokAmbVillage[] {
  if (slug === "cheezy-bites") return SOHAWA_VILLAGES;
  if (slug === "bella-vita-527") {
    return DHOK_AMB_VILLAGES.map((v) => ({ ...v, feePkr: 0 }));
  }
  if (slug === "mamu-pizza-991") return DHOK_AMB_VILLAGES;
  return [];
}

export function isVillageDeliveryRestaurant(slug: string): boolean {
  return (
    slug === "mamu-pizza-991" ||
    slug === "bella-vita-527" ||
    slug === "cheezy-bites"
  );
}

export function findDhokAmbVillageById(
  id: string | null | undefined,
  slug?: string
): DhokAmbVillage | null {
  if (!id) return null;
  const list = slug ? getVillagesForRestaurant(slug) : [...DHOK_AMB_VILLAGES, ...SOHAWA_VILLAGES];
  return list.find((v) => v.id === id) ?? null;
}

export function findNearestDhokAmbVillage(
  lat: number,
  lng: number,
  slug?: string
): DhokAmbVillage {
  const list = slug ? getVillagesForRestaurant(slug) : DHOK_AMB_VILLAGES;
  const pool = list.length > 0 ? list : DHOK_AMB_VILLAGES;
  let best = pool[0];
  let bestDist = Infinity;
  for (const v of pool) {
    const d = haversineKm(lat, lng, v.lat, v.lng);
    if (d < bestDist) {
      bestDist = d;
      best = v;
    }
  }
  return best;
}
