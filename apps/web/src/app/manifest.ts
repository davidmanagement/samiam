import type { MetadataRoute } from "next";

/** Web app manifest (D-055): lets people install SamIAm to their home screen. Served at /manifest.webmanifest. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "SamIAm",
    short_name: "SamIAm",
    description: "Design AI personalities with their own look, voice, story and memory, then talk with them. Always labeled as AI.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f6f3ee",
    theme_color: "#f6f3ee",
    lang: "en",
    categories: ["entertainment", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
