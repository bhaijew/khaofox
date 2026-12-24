import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Chaskbox",
    short_name: "Chaskbox",
    description:
      "Dil Se, Ghar Tak — Order fresh food from your favorite local restaurants with Cash on Delivery.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFF5EE",
    theme_color: "#E4002B",
    categories: ["food", "shopping", "lifestyle"],
    icons: [
      {
        src: "/icons/chaskbox-app-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/chaskbox-app-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/chaskbox-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Track My Order",
        short_name: "Track Order",
        url: "/track",
        icons: [{ src: "/icons/chaskbox-app-192.png", sizes: "192x192" }],
      },
      {
        name: "Partner Dashboard",
        short_name: "Partner",
        url: "/partner",
        icons: [{ src: "/icons/chaskbox-app-192.png", sizes: "192x192" }],
      },
    ],
  };
}
