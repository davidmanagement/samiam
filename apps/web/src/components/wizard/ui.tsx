"use client";

import type { ValidationIssue } from "@samiam/character-engine";

export function FieldError({ issues, field }: { issues: ValidationIssue[]; field: string }) {
  const found = issues.filter((i) => i.field === field);
  if (found.length === 0) return null;
  return (
    <p className="mt-2 text-sm text-[#8a1c12]" data-testid={"error-" + field}>
      {found[0].message}
    </p>
  );
}

export function Counter({ value, max }: { value: string; max: number }) {
  return (
    <span className={"text-xs " + (value.length > max ? "text-[#8a1c12]" : "text-muted")}>
      {value.length}/{max}
    </span>
  );
}

/** A big, tappable radio tile. The real radio input stays in the DOM for keyboard and screen-reader users. */
export function Tile({
  group,
  value,
  checked,
  onSelect,
  children,
  className = "",
}: {
  group: string;
  value: string;
  checked: boolean;
  onSelect: (value: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={"relative block cursor-pointer " + className}>
      <input type="radio" name={group} value={value} checked={checked} onChange={() => onSelect(value)} className="peer sr-only" />
      <span className="block h-full rounded-2xl border border-line bg-white p-3 transition hover:border-ink/40 peer-checked:border-accent peer-checked:ring-4 peer-checked:ring-accent-soft peer-focus-visible:ring-4 peer-focus-visible:ring-accent/40">
        {children}
      </span>
    </label>
  );
}

export function Pill({
  group,
  value,
  checked,
  onSelect,
  children,
}: {
  group: string;
  value: string;
  checked: boolean;
  onSelect: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="relative cursor-pointer">
      <input type="radio" name={group} value={value} checked={checked} onChange={() => onSelect(value)} className="peer sr-only" />
      <span className="block rounded-full border border-line bg-white px-4 py-2 text-sm transition hover:border-ink/40 peer-checked:border-ink peer-checked:bg-ink peer-checked:text-paper peer-focus-visible:ring-4 peer-focus-visible:ring-accent/40">
        {children}
      </span>
    </label>
  );
}

export const textInput =
  "mt-2 block w-full rounded-xl border border-line bg-white px-4 py-3 text-base outline-none transition focus:border-accent focus:ring-4 focus:ring-accent-soft";
