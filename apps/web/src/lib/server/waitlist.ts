import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { localStorePath } from "./backend";
import { resolveBackendMode } from "./backend/mode";

/** Creator waitlist and brand interest submissions (D-061). Inserted with the public anon key; RLS allows insert only. */

export interface CreatorApplication {
  name: string;
  email: string;
  platform: string;
  handle: string;
  audience_size: string;
  category: string;
  why: string;
  age_confirmed: true;
  likeness_authorized: true;
  contact_ok: true;
}

export interface BrandInterest {
  company: string;
  contact_name: string;
  email: string;
  use_case: string;
}

export type WaitlistTable = "creator_applications" | "brand_interest";

export const CREATOR_LIMITS = { name: 120, email: 200, platform: 60, handle: 120, audience_size: 60, category: 80, why: 2000 } as const;
export const BRAND_LIMITS = { company: 160, contact_name: 120, email: 200, use_case: 2000 } as const;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function cleanText(v: FormDataEntryValue | null, max: number): string {
  return String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max + 1);
}

export function validEmail(v: string): boolean {
  return v.length >= 3 && v.length <= 200 && EMAIL.test(v);
}

/** Honeypot: a field hidden from people; bots that fill every field give themselves away. */
export function honeypotFilled(fd: FormData): boolean {
  return String(fd.get("website") ?? "").trim() !== "";
}

async function insertRow(table: WaitlistTable, row: CreatorApplication | BrandInterest): Promise<boolean> {
  if (resolveBackendMode(process.env) === "local") {
    // Tests and local dev: append to a JSON-lines file beside the local dev store.
    const file = path.join(path.dirname(localStorePath()), "samiam-waitlist-" + table + ".jsonl");
    await mkdir(path.dirname(file), { recursive: true });
    await appendFile(file, JSON.stringify({ ...row, created_at: new Date().toISOString() }) + "\n");
    return true;
  }
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL as string).replace(/\/+$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;
  try {
    const res = await fetch(url + "/rest/v1/" + table, {
      method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export const insertCreatorApplication = (row: CreatorApplication) => insertRow("creator_applications", row);
export const insertBrandInterest = (row: BrandInterest) => insertRow("brand_interest", row);
