import { NextResponse } from "next/server";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

const AREA_COORDS = [
  { slug: "sohawa", name: "Sohawa", lat: 33.1333, lng: 73.4167 },
  { slug: "gujar-khan", name: "Gujar Khan", lat: 33.2556, lng: 73.3047 },
  { slug: "dhok-amb", name: "Dhok Amb", lat: 33.0998, lng: 73.2934 },
  { slug: "jhelum", name: "Jhelum", lat: 32.9425, lng: 73.7257 },
  { slug: "chakwal", name: "Chakwal", lat: 32.9328, lng: 72.863 },
  { slug: "dina", name: "Dina", lat: 33.0281, lng: 73.6003 },
] as const;

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function detectNearestArea(
  lat: number,
  lng: number,
  textHint: string
): { slug: string; name: string; distanceKm: number } {
  const lower = textHint.toLowerCase();
  if (lower.includes("dhok amb") || lower.includes("dokh amb")) {
    const target = AREA_COORDS[2];
    return {
      slug: target.slug,
      name: target.name,
      distanceKm: Number(haversineKm(lat, lng, target.lat, target.lng).toFixed(1)),
    };
  }
  if (lower.includes("gujar khan") || lower.includes("gujjar khan")) {
    const target = AREA_COORDS[1];
    return {
      slug: target.slug,
      name: target.name,
      distanceKm: Number(haversineKm(lat, lng, target.lat, target.lng).toFixed(1)),
    };
  }
  if (lower.includes("sohawa")) {
    const target = AREA_COORDS[0];
    return {
      slug: target.slug,
      name: target.name,
      distanceKm: Number(haversineKm(lat, lng, target.lat, target.lng).toFixed(1)),
    };
  }
  if (lower.includes("jhelum") || lower.includes("jehlum")) {
    const target = AREA_COORDS[3];
    return {
      slug: target.slug,
      name: target.name,
      distanceKm: Number(haversineKm(lat, lng, target.lat, target.lng).toFixed(1)),
    };
  }
  if (lower.includes("chakwal")) {
    const target = AREA_COORDS[4];
    return {
      slug: target.slug,
      name: target.name,
      distanceKm: Number(haversineKm(lat, lng, target.lat, target.lng).toFixed(1)),
    };
  }
  if (/\bdina\b/.test(lower)) {
    const target = AREA_COORDS[5];
    return {
      slug: target.slug,
      name: target.name,
      distanceKm: Number(haversineKm(lat, lng, target.lat, target.lng).toFixed(1)),
    };
  }

  let best: (typeof AREA_COORDS)[number] = AREA_COORDS[0];
  let bestDist = Infinity;
  for (const area of AREA_COORDS) {
    const d = haversineKm(lat, lng, area.lat, area.lng);
    if (d < bestDist) {
      bestDist = d;
      best = area;
    }
  }
  return {
    slug: best.slug,
    name: best.name,
    distanceKm: Number(bestDist.toFixed(1)),
  };
}

export async function GET(request: Request) {
  const limited = enforceRateLimit(
    `geocode:ip:${getClientIp(request)}`,
    30,
    60_000
  );
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return NextResponse.json(
      { error: "Valid latitude and longitude are required." },
      { status: 400 }
    );
  }

  let address = "";
  let city = "";
  let specificPlace = "";

  // Provider 1: OpenStreetMap Nominatim (server-side with compliant User-Agent)
  try {
    const nomRes = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1`,
      {
        headers: {
          "User-Agent": `KhaofoxMarketplace/1.0 (${process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://khaofox.vercel.app"})`,
          "Accept-Language": "en",
        },
        signal: AbortSignal.timeout(7_000),
        cache: "no-store",
      }
    );

    if (nomRes.ok) {
      const nom = (await nomRes.json()) as {
        name?: string;
        display_name?: string;
        address?: {
          amenity?: string;
          building?: string;
          road?: string;
          neighbourhood?: string;
          hamlet?: string;
          village?: string;
          suburb?: string;
          town?: string;
          city?: string;
          county?: string;
          state_district?: string;
        };
      };
      const a = nom.address;
      const localParts = [
        nom.name,
        a?.amenity || a?.building,
        a?.road,
        a?.neighbourhood || a?.hamlet || a?.village || a?.suburb,
        a?.town || a?.city,
      ].filter((v, idx, arr): v is string => Boolean(v) && arr.indexOf(v) === idx);

      if (localParts.length > 0) {
        specificPlace = localParts.join(", ");
      }
      if (nom.display_name) {
        address = nom.display_name.slice(0, 380);
      }
      city =
        a?.village ||
        a?.hamlet ||
        a?.town ||
        a?.city ||
        a?.suburb ||
        a?.county ||
        a?.state_district ||
        "";
    }
  } catch {
    // Fall through to Provider 2
  }

  // Provider 2: BigDataCloud free reverse geocode API (often has rural Pakistan village/locality names)
  let bdcLocality = "";
  let bdcAddress = "";
  try {
    const bdcRes = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        lat
      )}&longitude=${encodeURIComponent(lng)}&localityLanguage=en`,
      {
        signal: AbortSignal.timeout(7_000),
        cache: "no-store",
      }
    );
    if (bdcRes.ok) {
      const bdc = (await bdcRes.json()) as {
        locality?: string;
        city?: string;
        principalSubdivision?: string;
        countryName?: string;
      };
      bdcLocality = bdc.locality || bdc.city || "";
      const parts = [
        bdc.locality,
        bdc.city,
        bdc.principalSubdivision,
        bdc.countryName,
      ].filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx);
      if (parts.length > 0) {
        bdcAddress = parts.join(", ").slice(0, 380);
      }
    }
  } catch {
    // Ignore BDC errors
  }

  const area = detectNearestArea(lat, lng, `${city} ${bdcLocality} ${address} ${bdcAddress}`);

  // Prefer the most specific real village/street name over generic "Sohawa Tehsil, Jhelum District..."
  if (specificPlace) {
    address = area.distanceKm <= 12 && !specificPlace.toLowerCase().includes(area.name.toLowerCase())
      ? `${specificPlace}, ${area.name}`
      : specificPlace;
  } else if (bdcLocality && (!address || address.startsWith("Sohawa Tehsil"))) {
    address = bdcAddress || `${bdcLocality}, ${area.name}`;
  } else if (!address) {
    address = `Near ${area.name} (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
  } else if (
    area.distanceKm <= 12 &&
    !address.toLowerCase().includes(area.name.toLowerCase())
  ) {
    address = `Near ${area.name} (${area.distanceKm} km) — ${address}`;
  }

  if (!city) {
    city = bdcLocality || area.name;
  }

  return NextResponse.json(
    {
      address,
      city: city || area.name,
      areaSlug: area.slug,
      areaName: area.name,
      distanceKm: area.distanceKm,
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
