import type { MetadataRoute } from "next";
import { query } from "@/lib/db";
import { getSiteUrl } from "@/lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      changeFrequency: "hourly",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/track`,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/partner/register`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/about`,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${siteUrl}/contact`,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${siteUrl}/faq`,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${siteUrl}/privacy-policy`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${siteUrl}/terms`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  try {
    const [areasRes, result] = await Promise.all([
      query<{ slug: string }>(
        `SELECT slug FROM areas WHERE is_active = TRUE ORDER BY name ASC`
      ),
      query<{
        slug: string;
        area_slug: string;
        updated_at: string;
      }>(
        `SELECT r.slug, a.slug AS area_slug, r.updated_at::text AS updated_at
         FROM restaurants r
         INNER JOIN areas a ON a.id = r.area_id
         WHERE r.is_active = TRUE AND a.is_active = TRUE
         ORDER BY r.is_sponsored DESC, r.rating DESC, r.name ASC`
      ),
    ]);

    const areaRoutes: MetadataRoute.Sitemap = areasRes.rows.map((area) => ({
      url: `${siteUrl}/restaurants/${area.slug}`,
      changeFrequency: "daily",
      priority: 0.85,
    }));

    const restaurantRoutes: MetadataRoute.Sitemap = result.rows.map((row) => ({
      url: `${siteUrl}/restaurants/${row.area_slug}/${row.slug}`,
      lastModified: new Date(row.updated_at),
      changeFrequency: "daily",
      priority: 0.9,
    }));

    return [...staticRoutes, ...areaRoutes, ...restaurantRoutes];
  } catch {
    return staticRoutes;
  }
}
