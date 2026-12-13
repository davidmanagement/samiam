/** Security headers. The Content-Security-Policy is built per request with a fresh nonce (middleware); the rest are static (next.config.ts). */

export interface CspOptions {
  nonce: string;
  /** Supabase project origin (e.g. https://abc.supabase.co), if the browser ever talks to it. */
  supabaseOrigin?: string;
  dev?: boolean;
}

export function buildCsp({ nonce, supabaseOrigin, dev }: CspOptions): string {
  const connect = ["'self'", ...(supabaseOrigin ? [supabaseOrigin] : [])];
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // Nonce-based: only scripts Next.js itself emits run. 'strict-dynamic' lets those load their own chunks.
    "script-src": ["'self'", "'nonce-" + nonce + "'", "'strict-dynamic'", ...(dev ? ["'unsafe-eval'"] : [])],
    // Inline styles are still allowed: Tailwind/Next and React style attributes need them. Styles cannot run code.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:"],
    // Welcome video is same-origin; read-aloud audio arrives from /api/tts as a blob.
    "media-src": ["'self'", "blob:", "data:"],
    "font-src": ["'self'", "data:"],
    "connect-src": connect,
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "frame-src": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    // Checkout and billing portal are form posts that redirect to Stripe.
    "form-action": ["'self'", "https://checkout.stripe.com", "https://billing.stripe.com"],
    "frame-ancestors": ["'none'"],
  };
  const parts = Object.entries(directives).map(([k, v]) => k + " " + v.join(" "));
  if (!dev) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

export const STATIC_SECURITY_HEADERS: { key: string; value: string }[] = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
