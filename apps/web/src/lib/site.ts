/** Public site settings used by metadata, the sitemap, legal pages and the contact page. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://samiam-gamma.vercel.app").replace(/\/$/, "");

/** Support address shown on Contact, Terms and Privacy. Unset = the pages point to the in-app options instead. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null;

/** The operator named in the legal pages. */
export const OPERATOR = process.env.NEXT_PUBLIC_LEGAL_OPERATOR?.trim() || "David Management and Consulting LLC";

/** Last-updated date shown on the Terms and Privacy pages. */
export const LEGAL_UPDATED = "December 12, 2026";

export const PUBLIC_PAGES = ["/", "/pricing", "/terms", "/privacy", "/contact", "/signup", "/login", "/security", "/safety"] as const;
