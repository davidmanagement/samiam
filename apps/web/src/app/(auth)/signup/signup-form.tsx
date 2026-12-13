"use client";

import { MINIMUM_AGE, PASSWORD_MIN } from "@samiam/shared";
import Link from "next/link";
import { useActionState } from "react";
import { signUpAction } from "@/app/actions/auth";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { PasswordField } from "@/components/password-field";

export function SignUpForm() {
  const [state, action] = useActionState(signUpAction, undefined);
  return (
    <form action={action} className="space-y-5">
      <FormMessage state={state} />
      <Field label="Display name" name="displayName" autoComplete="nickname" maxLength={60} defaultValue={state?.values?.displayName} />
      <Field label="Email" name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="new-password"
        showMeter
        hint={"At least " + PASSWORD_MIN + " characters. A few unrelated words is easy to remember and hard to guess."}
      />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="ageConfirmed" required defaultChecked={state?.values?.ageConfirmed === "on"} className="mt-0.5 h-4 w-4 accent-accent" />
        <span>I am {MINIMUM_AGE} or older.</span>
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="termsAccepted" required defaultChecked={state?.values?.termsAccepted === "on"} className="mt-0.5 h-4 w-4 accent-accent" />
        <span>
          I understand every SamIAm character is an AI, and I won&apos;t create characters of real people without their consent.
        </span>
      </label>
      <SubmitButton>Create account</SubmitButton>
      <p className="text-center text-xs text-muted">
        By creating an account you agree to our{" "}
        <Link href="/terms" className="underline underline-offset-4">
          Terms of Service
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline underline-offset-4">
          Privacy Policy
        </Link>
        . See how we protect your account on our{" "}
        <Link href="/security" className="underline underline-offset-4">
          Security page
        </Link>
        .
      </p>
      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-ink underline underline-offset-4">
          Log in
        </Link>
      </p>
    </form>
  );
}
