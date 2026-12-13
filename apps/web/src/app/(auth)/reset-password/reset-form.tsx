"use client";

import { useActionState } from "react";
import { resetPasswordAction } from "@/app/actions/auth";
import { FormMessage, SubmitButton } from "@/components/form";
import { PasswordField } from "@/components/password-field";

export function ResetForm({ needsCode }: { needsCode: boolean }) {
  const [state, action] = useActionState(resetPasswordAction, undefined);
  return (
    <form action={action} className="space-y-5">
      <FormMessage state={state} />
      <PasswordField label="New password" name="password" autoComplete="new-password" showMeter hint="At least 12 characters." />
      <PasswordField label="Confirm new password" name="confirm" autoComplete="new-password" />
      {needsCode && (
        <div>
          <label htmlFor="field-code" className="block text-sm font-medium">
            Authenticator code
          </label>
          <input
            id="field-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            required
            className="mt-2 block w-full rounded-xl border border-line bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-4 focus:ring-accent-soft"
          />
          <p className="mt-1.5 text-xs text-muted">Your account has two-step login on, so a reset also needs a code.</p>
        </div>
      )}
      <SubmitButton>Set new password</SubmitButton>
    </form>
  );
}
