import type { MetadataRoute } from "next";

// Installable web app (PWA). Icons come from the brand kit (brand-kit/03-web-icons): "any" has the
// mark at 60% of the square, "maskable" keeps it inside Android's 80% safe zone.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Fursah House",
    short_name: "Fursah",
    description: "Where founders and opportunities meet.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FBF5EA",
    theme_color: "#FBF5EA",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
