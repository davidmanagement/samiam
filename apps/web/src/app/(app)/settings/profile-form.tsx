"use client";

import { useActionState } from "react";
import { updateProfileAction } from "@/app/actions/settings";
import { Field, FormMessage, SubmitButton } from "@/components/form";

export function ProfileForm({ displayName }: { displayName: string }) {
  const [state, action] = useActionState(updateProfileAction, undefined);
  return (
    <form action={action} className="space-y-5">
      <FormMessage state={state} />
      <Field label="Display name" name="displayName" defaultValue={displayName} maxLength={60} />
      <div className="sm:w-48">
        <SubmitButton>Save changes</SubmitButton>
      </div>
    </form>
  );
}
