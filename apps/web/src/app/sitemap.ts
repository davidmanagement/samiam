import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages: { path: string; priority: number }[] = [
    { path: "/", priority: 1 },
    { path: "/pricing", priority: 0.9 },
    { path: "/signup", priority: 0.7 },
    { path: "/login", priority: 0.3 },
    { path: "/contact", priority: 0.4 },
    { path: "/terms", priority: 0.3 },
    { path: "/privacy", priority: 0.3 },
    { path: "/security", priority: 0.4 },
    { path: "/safety", priority: 0.5 },
    { path: "/investors", priority: 0.3 },
    { path: "/creators", priority: 0.5 },
  ];
  return pages.map((p) => ({ url: SITE_URL + (p.path === "/" ? "" : p.path), changeFrequency: "weekly", priority: p.priority }));
}
