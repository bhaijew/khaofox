import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { CircleLoader } from "@/components/CircleLoader";
import { RestaurantView } from "@/components/RestaurantView";
import { getRestaurantBySlug } from "@/lib/restaurants";
import { getSiteUrl, SITE_NAME } from "@/lib/seo";
import { formatStoreHours } from "@/lib/store-hours";

const AREA_ALIAS_MAP: Record<string, string> = {
  soh: "sohawa",
  gk: "gujar-khan",
  gujar: "gujar-khan",
  "dokh-amb": "dhok-amb",
  dhokamb: "dhok-amb",
  jehlum: "jhelum",
  jlm: "jhelum",
  ckw: "chakwal",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ area: string; slug: string }>;
}): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const restaurant = await getRestaurantBySlug(slug);

  if (!restaurant) {
    return {
      title: "Restaurant Not Found",
      robots: { index: false, follow: false },
    };
  }

  const siteUrl = getSiteUrl();
  const canonicalPath = `/restaurants/${restaurant.areaSlug}/${restaurant.slug}`;
  const hours = formatStoreHours(restaurant.openingTime, restaurant.closingTime);
  const feeText =
    restaurant.deliveryFeePkr > 0
      ? `Rs. ${restaurant.deliveryFeePkr} Delivery`
      : "Free Delivery";
  const topCategories = restaurant.categories.slice(0, 4).join(", ");
  const title = `${restaurant.name} Menu & Delivery in ${restaurant.areaName}`;
  const description = `Order online from ${restaurant.name} in ${restaurant.areaName} on ${SITE_NAME}. ${
    topCategories ? `Popular: ${topCategories}. ` : ""
  }Timings: ${hours} • ${feeText} • Cash on Delivery & Self-Pickup.`;

  const ogImage =
    restaurant.bannerUrl && !restaurant.bannerUrl.startsWith("data:")
      ? restaurant.bannerUrl
      : restaurant.logoUrl && !restaurant.logoUrl.startsWith("data:")
      ? restaurant.logoUrl
      : "/og-image.jpg";

  return {
    title,
    description,
    keywords: [
      restaurant.name,
      `${restaurant.name} ${restaurant.areaName}`,
      `${restaurant.name} menu`,
      `${restaurant.areaName} food delivery`,
      ...restaurant.categories.map((c) => `${c} ${restaurant.areaName}`),
      SITE_NAME,
    ],
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: "website",
      locale: "en_PK",
      url: `${siteUrl}${canonicalPath}`,
      siteName: SITE_NAME,
      title: `${title} | ${SITE_NAME}`,
      description,
      images: [
        {
          url: ogImage,
          alt: `${restaurant.name} — ${restaurant.areaName}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${SITE_NAME}`,
      description,
      images: [ogImage],
    },
  };
}

async function AreaRestaurantContent({
  params,
}: {
  params: Promise<{ area: string; slug: string }>;
}) {
  const { area, slug } = await params;
  const restaurant = await getRestaurantBySlug(slug);

  if (!restaurant) {
    notFound();
  }

  const normalizedArea = area.trim().toLowerCase();
  const canonicalArea = AREA_ALIAS_MAP[normalizedArea] ?? normalizedArea;

  if (canonicalArea !== restaurant.areaSlug) {
    redirect(`/restaurants/${restaurant.areaSlug}/${restaurant.slug}`);
  }

  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}/restaurants/${restaurant.areaSlug}/${restaurant.slug}`;
  const restaurantJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Restaurant",
        "@id": `${canonicalUrl}#restaurant`,
        name: restaurant.name,
        url: canonicalUrl,
        image:
          restaurant.bannerUrl && !restaurant.bannerUrl.startsWith("data:")
            ? restaurant.bannerUrl.startsWith("http")
              ? restaurant.bannerUrl
              : `${siteUrl}${restaurant.bannerUrl}`
            : `${siteUrl}/og-image.jpg`,
        servesCuisine:
          restaurant.categories.length > 0
            ? restaurant.categories
            : ["Pakistani", "Fast Food"],
        priceRange: "PKR",
        acceptsReservations: false,
        address: {
          "@type": "PostalAddress",
          addressLocality: restaurant.areaName,
          addressCountry: "PK",
        },
        ...(restaurant.reviewCount > 0
          ? {
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: restaurant.rating.toFixed(1),
                reviewCount: restaurant.reviewCount,
                bestRating: "5",
                worstRating: "1",
              },
            }
          : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: `${siteUrl}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: restaurant.areaName,
            item: `${siteUrl}/`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: restaurant.name,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(restaurantJsonLd) }}
      />
      <RestaurantView restaurant={restaurant} />
    </>
  );
}

export default function AreaRestaurantDetailPage({
  params,
}: {
  params: Promise<{ area: string; slug: string }>;
}) {
  return (
    <Suspense fallback={<CircleLoader />}>
      <AreaRestaurantContent params={params} />
    </Suspense>
  );
}
