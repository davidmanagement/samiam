import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@samiam/shared",
    "@samiam/ui",
    "@samiam/ai-engine",
    "@samiam/character-engine",
    "@samiam/memory-engine",
    "@samiam/voice-engine",
    "@samiam/avatar-engine",
    "@samiam/payments",
  ],
  poweredByHeader: false,
};

export default nextConfig;
