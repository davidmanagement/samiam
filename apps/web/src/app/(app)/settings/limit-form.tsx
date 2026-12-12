"use client";

import { useActionState } from "react";
import { updateMessageCapAction } from "@/app/actions/chat";
import { FormMessage, SubmitButton } from "@/components/form";

export function LimitForm({ value, max }: { value: number | null; max: number }) {
  const [state, action] = useActionState(updateMessageCapAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div>
        <label htmlFor="dailyMessageCap" className="text-sm font-medium">
          Daily message limit
        </label>
        <p className="mt-1 text-sm text-muted">
          The most AI replies you want per day (resets at midnight UTC). Leave empty to use the app limit of {max}.
        </p>
        <input
          id="dailyMessageCap"
          name="dailyMessageCap"
          type="number"
          inputMode="numeric"
          min={1}
          max={max}
          defaultValue={value ?? ""}
          placeholder={String(max)}
          className="mt-2 w-32 rounded-2xl border border-line bg-paper px-4 py-2.5 outline-none focus:border-ink"
        />
      </div>
      <div className="sm:w-48">
        <SubmitButton>Save limit</SubmitButton>
      </div>
    </form>
  );
}
