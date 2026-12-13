import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Fraunces, Inter } from "next/font/google";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", style: ["normal", "italic"] });

const DESCRIPTION =
  "Design AI personalities with their own look, voice, story and memory, then talk with them. Always labeled as AI. Never someone's likeness without consent.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "SamIAm · Create AI personalities, honestly", template: "%s · SamIAm" },
  description: DESCRIPTION,
  applicationName: "SamIAm",
  keywords: ["AI characters", "AI companion", "AI personality", "character chat", "AI voice", "honest AI"],
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "SamIAm", title: "SamIAm · Create AI personalities, honestly", description: DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: "SamIAm · Create AI personalities, honestly", description: DESCRIPTION },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: "#f6f3ee" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Reading request headers makes every page render per request, which is what lets middleware attach a fresh
  // Content-Security-Policy nonce to Next.js's scripts (a strict CSP: no 'unsafe-inline' scripts).
  await headers();
  return (
    <html lang="en" className={inter.variable + " " + fraunces.variable}>
      <body className="bg-paper font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
