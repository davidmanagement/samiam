"use client";

import { useActionState } from "react";
import { cancelMfaLoginAction, verifyMfaLoginAction } from "@/app/actions/auth";
import { FormMessage, SubmitButton } from "@/components/form";

export function VerifyForm() {
  const [state, action] = useActionState(verifyMfaLoginAction, undefined);
  return (
    <div className="space-y-5">
      <form action={action} className="space-y-5">
        <FormMessage state={state} />
        <div>
          <label htmlFor="field-code" className="block text-sm font-medium">
            6-digit code
          </label>
          <input
            id="field-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            required
            autoFocus
            className="mt-2 block w-full rounded-xl border border-line bg-white px-4 py-3 text-center text-2xl tracking-[0.4em] outline-none transition focus:border-accent focus:ring-4 focus:ring-accent-soft"
          />
          <p className="mt-1.5 text-xs text-muted">Codes change every 30 seconds. Lost your device? See the recovery notes on our Security page.</p>
        </div>
        <SubmitButton>Verify and log in</SubmitButton>
      </form>
      <form action={cancelMfaLoginAction}>
        <button type="submit" className="w-full text-center text-sm text-muted underline underline-offset-4">
          Cancel and start over
        </button>
      </form>
    </div>
  );
}
