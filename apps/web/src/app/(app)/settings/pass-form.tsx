"use client";

import { useActionState } from "react";
import { redeemPassAction } from "@/app/actions/pass";
import { FormMessage, SubmitButton } from "@/components/form";

export function PassForm() {
  const [state, action] = useActionState(redeemPassAction, undefined);
  return (
    <form action={action} className="space-y-3" data-testid="pass-form">
      <FormMessage state={state} />
      <div>
        <label htmlFor="licenseKey" className="text-sm font-medium">
          License key from your Gumroad receipt
        </label>
        <input
          id="licenseKey"
          name="licenseKey"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          maxLength={80}
          placeholder="XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX"
          className="mt-2 block w-full rounded-xl border border-line bg-white px-4 py-3 font-mono text-sm outline-none transition focus:border-accent focus:ring-4 focus:ring-accent-soft"
        />
      </div>
      <div className="sm:w-56">
        <SubmitButton>Redeem pass</SubmitButton>
      </div>
    </form>
  );
}
