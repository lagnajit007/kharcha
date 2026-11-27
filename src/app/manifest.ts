import type { MetadataRoute } from "next";
import { themeColors } from "@/lib/theme-colors";

// share_target is added in milestone M6.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kharcha",
    short_name: "Kharcha",
    description: "Track what your UPI payments actually bought.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: themeColors.light,
    theme_color: themeColors.light,
    categories: ["finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
