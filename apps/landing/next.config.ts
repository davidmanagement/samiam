import type { NextConfig } from "next";

// Static export of the marketing page only, for GitHub Pages.
// PAGES_BASE_PATH is "/samiam" on GitHub Pages and empty for a custom domain.
const basePath = process.env.PAGES_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  transpilePackages: ["@samiam/ui"],
};

export default nextConfig;
