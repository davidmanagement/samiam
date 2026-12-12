import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "SamIAm · Create AI personalities, honestly",
  description:
    "Design AI personalities with their own look, voice, story and memory, then talk with them. Always labeled as AI. Never someone's likeness without consent.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable + " " + fraunces.variable}>
      <body>{children}</body>
    </html>
  );
}
