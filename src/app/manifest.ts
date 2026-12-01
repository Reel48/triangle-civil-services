import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

// Used when the site is saved to an Android home screen. Icons are generated
// from the TCS triangle by scripts/build-brand-icons.mjs.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: site.name,
    short_name: "TCS",
    description: site.description,
    start_url: "/",
    display: "browser",
    background_color: "#ffffff",
    theme_color: "#1e2445",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
