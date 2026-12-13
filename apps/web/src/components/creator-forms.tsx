"use client";

import Link from "next/link";
import { useActionState } from "react";
import { brandInterestAction, creatorApplicationAction } from "@/app/actions/creators";
import { FormMessage, SubmitButton } from "@/components/form";

const INPUT = "mt-2 block w-full rounded-xl border border-line bg-white px-4 py-3 text-base outline-none transition focus:border-accent focus:ring-4 focus:ring-accent-soft";

const PLATFORMS = ["YouTube", "TikTok", "Instagram", "Twitch", "X", "Podcast", "Other"];
const CATEGORIES = ["Education", "Entertainment", "Comedy", "Music", "Gaming", "Fitness and wellness", "Lifestyle", "Business", "Faith and inspiration", "Other"];
const AUDIENCE = ["Under 1,000", "1,000 – 10,000", "10,000 – 100,000", "100,000 – 1 million", "Over 1 million"];

function Text({ id, label, name, defaultValue, ...rest }: { id: string; label: string; name: string; defaultValue?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <input id={id} name={name} required defaultValue={defaultValue} className={INPUT} {...rest} />
    </div>
  );
}

function Select({ id, label, name, options, defaultValue }: { id: string; label: string; name: string; options: string[]; defaultValue?: string }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <select id={id} name={name} required defaultValue={defaultValue ?? ""} className={INPUT}>
        <option value="" disabled>Choose one</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

function Area({ id, label, name, maxLength, defaultValue, hint }: { id: string; label: string; name: string; maxLength: number; defaultValue?: string; hint?: string }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <textarea id={id} name={name} rows={4} required maxLength={maxLength} defaultValue={defaultValue} className={INPUT} />
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Hidden from people and screen readers; bots that fill every field reveal themselves. */
function Honeypot({ id }: { id: string }) {
  return (
    <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
      <label htmlFor={id}>Leave this field empty</label>
      <input id={id} name="website" type="text" tabIndex={-1} autoComplete="off" />
    </div>
  );
}

function Check({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" name={name} required className="mt-0.5 h-4 w-4 accent-accent" />
      <span>{children}</span>
    </label>
  );
}

export function CreatorApplicationForm() {
  const [state, action] = useActionState(creatorApplicationAction, undefined);
  const v = state?.values ?? {};
  if (state?.message) return <FormMessage state={state} />;
  return (
    <form action={action} className="relative space-y-5" data-testid="creator-form">
      <FormMessage state={state} />
      <Honeypot id="creator-website" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Text id="cr-name" label="Name" name="name" autoComplete="name" maxLength={120} defaultValue={v.name} />
        <Text id="cr-email" label="Email" name="email" type="email" autoComplete="email" maxLength={200} defaultValue={v.email} />
        <Select id="cr-platform" label="Main platform" name="platform" options={PLATFORMS} defaultValue={v.platform} />
        <Text id="cr-handle" label="Handle on that platform" name="handle" maxLength={120} defaultValue={v.handle} />
        <Select id="cr-audience" label="Approximate audience size" name="audience_size" options={AUDIENCE} defaultValue={v.audience_size} />
        <Select id="cr-category" label="Content category" name="category" options={CATEGORIES} defaultValue={v.category} />
      </div>
      <Area id="cr-why" label="Why do you want to join?" name="why" maxLength={2000} defaultValue={v.why} hint="Please don't include photos, voice recordings, ID details or payment details. We don't collect them." />
      <div className="space-y-3">
        <Check name="age">I am 18 or older.</Check>
        <Check name="likeness">I am the person in this likeness and voice, or I am authorized to license them.</Check>
        <Check name="contact">I agree to be contacted by SamIAm about this application.</Check>
      </div>
      <p className="text-xs text-muted">
        Applying is not a license or agreement. No AI of you will be created without a separate signed agreement and an identity and consent check. See our{" "}
        <Link href="/privacy" className="underline underline-offset-4">Privacy Policy</Link>.
      </p>
      <SubmitButton>Join the creator waitlist</SubmitButton>
    </form>
  );
}

export function BrandInterestForm() {
  const [state, action] = useActionState(brandInterestAction, undefined);
  const v = state?.values ?? {};
  if (state?.message) return <FormMessage state={state} />;
  return (
    <form action={action} className="relative space-y-5" data-testid="brand-form">
      <FormMessage state={state} />
      <Honeypot id="brand-website" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Text id="br-company" label="Company" name="company" autoComplete="organization" maxLength={160} defaultValue={v.company} />
        <Text id="br-contact" label="Contact name" name="contact_name" autoComplete="name" maxLength={120} defaultValue={v.contact_name} />
      </div>
      <Text id="br-email" label="Email" name="email" type="email" autoComplete="email" maxLength={200} defaultValue={v.email} />
      <Area id="br-usecase" label="Use case" name="use_case" maxLength={2000} defaultValue={v.use_case} />
      <SubmitButton>Register brand interest</SubmitButton>
    </form>
  );
}
