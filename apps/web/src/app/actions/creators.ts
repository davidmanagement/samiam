"use server";

import type { FormState } from "./auth";
import { rateLimited, requestIp } from "@/lib/server/security/guard";
import {
  BRAND_LIMITS,
  CREATOR_LIMITS,
  cleanText,
  honeypotFilled,
  insertBrandInterest,
  insertCreatorApplication,
  validEmail,
} from "@/lib/server/waitlist";

const CREATOR_LIMIT = (ip: string) => [{ scope: "creators-ip", id: ip, limit: 5, windowSec: 3600, relaxable: true }];
const BRAND_LIMIT = (ip: string) => [{ scope: "brands-ip", id: ip, limit: 5, windowSec: 3600, relaxable: true }];

const SAVE_FAILED = "Sorry, we couldn't save your submission right now. Please try again later, or email us from the Contact page.";
const THANKS_CREATOR = "Thank you. Your application is on the waitlist. The creator program is planned, not live; we'll contact you if it moves forward.";
const THANKS_BRAND = "Thank you. We've recorded your interest. Brand licensing is planned, not live; we'll contact you if it moves forward.";

const checked = (fd: FormData, name: string) => fd.get(name) === "on";

export async function creatorApplicationAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (honeypotFilled(fd)) return { message: THANKS_CREATOR }; // silently drop bots
  const row = {
    name: cleanText(fd.get("name"), CREATOR_LIMITS.name),
    email: cleanText(fd.get("email"), CREATOR_LIMITS.email).toLowerCase(),
    platform: cleanText(fd.get("platform"), CREATOR_LIMITS.platform),
    handle: cleanText(fd.get("handle"), CREATOR_LIMITS.handle),
    audience_size: cleanText(fd.get("audience_size"), CREATOR_LIMITS.audience_size),
    category: cleanText(fd.get("category"), CREATOR_LIMITS.category),
    why: cleanText(fd.get("why"), CREATOR_LIMITS.why),
  };
  const values = { ...row };
  for (const [k, max] of Object.entries(CREATOR_LIMITS)) {
    const v = row[k as keyof typeof row];
    if (!v) return { error: "Please fill in every field.", values };
    if (v.length > max) return { error: "One of your answers is too long. Please shorten it.", values };
  }
  if (!validEmail(row.email)) return { error: "Please enter a valid email address.", values };
  if (!checked(fd, "age") || !checked(fd, "likeness") || !checked(fd, "contact")) {
    return { error: "Please tick all three confirmations.", values };
  }
  const limited = await rateLimited(CREATOR_LIMIT(await requestIp()));
  if (limited) return { error: limited, values };
  const ok = await insertCreatorApplication({ ...row, age_confirmed: true, likeness_authorized: true, contact_ok: true });
  return ok ? { message: THANKS_CREATOR } : { error: SAVE_FAILED, values };
}

export async function brandInterestAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (honeypotFilled(fd)) return { message: THANKS_BRAND };
  const row = {
    company: cleanText(fd.get("company"), BRAND_LIMITS.company),
    contact_name: cleanText(fd.get("contact_name"), BRAND_LIMITS.contact_name),
    email: cleanText(fd.get("email"), BRAND_LIMITS.email).toLowerCase(),
    use_case: cleanText(fd.get("use_case"), BRAND_LIMITS.use_case),
  };
  const values = { ...row };
  for (const [k, max] of Object.entries(BRAND_LIMITS)) {
    const v = row[k as keyof typeof row];
    if (!v) return { error: "Please fill in every field.", values };
    if (v.length > max) return { error: "One of your answers is too long. Please shorten it.", values };
  }
  if (!validEmail(row.email)) return { error: "Please enter a valid email address.", values };
  const limited = await rateLimited(BRAND_LIMIT(await requestIp()));
  if (limited) return { error: limited, values };
  const ok = await insertBrandInterest(row);
  return ok ? { message: THANKS_BRAND } : { error: SAVE_FAILED, values };
}
