"use client";

import { passwordStrength } from "@samiam/shared";
import { useState } from "react";

const BAR = ["bg-[#c0392b]", "bg-[#c0392b]", "bg-[#d68910]", "bg-[#2e8b57]", "bg-[#1e7a46]"];

/** Password input with a live strength meter. The server still enforces every rule (and the breached-password check). */
export function PasswordField(props: {
  label: string;
  name: string;
  autoComplete?: string;
  email?: string;
  showMeter?: boolean;
  hint?: string;
}) {
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);
  const id = "field-" + props.name;
  const strength = passwordStrength(value, { email: props.email });
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {props.label}
      </label>
      <div className="relative mt-2">
        <input
          id={id}
          name={props.name}
          type={show ? "text" : "password"}
          autoComplete={props.autoComplete}
          required
          maxLength={128}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-describedby={props.showMeter ? id + "-strength" : undefined}
          className="block w-full rounded-xl border border-line bg-white py-3 pl-4 pr-20 text-base outline-none transition focus:border-accent focus:ring-4 focus:ring-accent-soft"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-pressed={show}
          className="absolute inset-y-0 right-2 my-auto h-8 rounded-full px-3 text-xs text-muted hover:text-ink"
        >
          {show ? "Hide" : "Show"}
        </button>
      </div>
      {props.showMeter ? (
        <div id={id + "-strength"} className="mt-2" aria-live="polite">
          <div className="flex gap-1" aria-hidden>
            {[1, 2, 3, 4].map((i) => (
              <span key={i} className={"h-1.5 flex-1 rounded-full " + (value && strength.score >= i ? BAR[strength.score] : "bg-line")} />
            ))}
          </div>
          <p className="mt-1.5 text-xs text-muted" data-testid="password-strength">
            {value ? strength.label + ". " + strength.tip : props.hint}
          </p>
        </div>
      ) : (
        props.hint && <p className="mt-1.5 text-xs text-muted">{props.hint}</p>
      )}
    </div>
  );
}
