/** Public site settings used by metadata, the sitemap, legal pages and the contact page. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://samiam-gamma.vercel.app").replace(/\/$/, "");

/** Support address chosen by the owner (D-056), shown on Contact, Terms, Privacy, Security and Safety. */
export const SUPPORT_EMAIL = "Hoss906@proton.me";

/** Support address shown on the public pages. NEXT_PUBLIC_CONTACT_EMAIL overrides the default if ever needed. */
export const CONTACT_EMAIL: string | null = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || SUPPORT_EMAIL;

/** The operator named in the legal pages. */
export const OPERATOR = process.env.NEXT_PUBLIC_LEGAL_OPERATOR?.trim() || "David Management and Consulting LLC";

/** Last-updated date shown on the Terms and Privacy pages. */
export const LEGAL_UPDATED = "December 12, 2026";

export const PUBLIC_PAGES = ["/", "/pricing", "/terms", "/privacy", "/contact", "/signup", "/login", "/security", "/safety", "/investors", "/creators"] as const;
