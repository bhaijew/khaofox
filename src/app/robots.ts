import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/restaurants/", "/about", "/contact", "/faq", "/track", "/partner/register", "/privacy-policy", "/terms"],
        disallow: [
          "/admin",
          "/admin/",
          "/partner/login",
          "/partner/products",
          "/partner/deals",
          "/partner/categories",
          "/partner/catalog",
          "/partner/coupons",
          "/partner/history",
          "/partner/subscription",
          "/partner/promotions",
          "/api/",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
