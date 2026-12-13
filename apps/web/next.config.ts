import type { NextConfig } from "next";
import { STATIC_SECURITY_HEADERS } from "./src/lib/server/security/csp";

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
  async headers() {
    // The Content-Security-Policy is set per request in src/middleware.ts (it carries a nonce).
    return [
      { source: "/:path*", headers: STATIC_SECURITY_HEADERS },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/auth/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      // Service worker (D-055): always revalidate so a new deploy replaces the old worker promptly.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
};

export default nextConfig;
