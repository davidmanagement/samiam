"use client";

import { useActionState } from "react";
import {
  changePasswordAction,
  confirmMfaEnrollAction,
  deleteAccountAction,
  disableMfaAction,
  signOutEverywhereAction,
  startMfaEnrollAction,
} from "@/app/actions/security";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { PasswordField } from "@/components/password-field";

export function ChangePasswordForm({ email }: { email: string }) {
  const [state, action] = useActionState(changePasswordAction, undefined);
  return (
    <form action={action} className="space-y-5" data-testid="change-password-form">
      <FormMessage state={state} />
      <Field label="Current password" name="current" type="password" autoComplete="current-password" />
      <PasswordField label="New password" name="password" autoComplete="new-password" email={email} showMeter hint="At least 12 characters." />
      <PasswordField label="Confirm new password" name="confirm" autoComplete="new-password" />
      <div className="sm:w-56">
        <SubmitButton>Change password</SubmitButton>
      </div>
      <p className="text-xs text-muted">Changing your password signs out every other device.</p>
    </form>
  );
}

export function MfaPanel({ enabled }: { enabled: boolean }) {
  const [start, startAction] = useActionState(async () => startMfaEnrollAction(), undefined);
  const [confirm, confirmAction] = useActionState(confirmMfaEnrollAction, undefined);
  const [disable, disableAction] = useActionState(disableMfaAction, undefined);

  if (enabled) {
    return (
      <div className="space-y-4" data-testid="mfa-on">
        <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm">
          <strong>Two-step login is on.</strong> You need a code from your authenticator app every time you log in.
        </p>
        <FormMessage state={confirm} />
        <details className="text-sm">
          <summary className="cursor-pointer text-muted underline underline-offset-4">Turn off two-step login</summary>
          <form action={disableAction} className="mt-4 max-w-sm space-y-4">
            <FormMessage state={disable} />
            <Field label="Confirm with your password" name="mfaPassword" type="password" autoComplete="current-password" />
            <SubmitButton>Turn off two-step login</SubmitButton>
          </form>
        </details>
      </div>
    );
  }

  const enroll = start?.enroll;
  if (!enroll) {
    return (
      <form action={startAction} className="space-y-4" data-testid="mfa-off">
        <FormMessage state={start} />
        <p className="text-sm text-muted">
          Add a second lock: after your password, SamIAm asks for a 6-digit code from an authenticator app (Google Authenticator, Microsoft
          Authenticator, 1Password, Authy…). Free, and strongly recommended.
        </p>
        <div className="sm:w-64">
          <SubmitButton>Set up two-step login</SubmitButton>
        </div>
      </form>
    );
  }
  return (
    <div className="space-y-5" data-testid="mfa-enroll">
      <ol className="list-decimal space-y-2 pl-5 text-sm">
        <li>Open your authenticator app and add a new account.</li>
        <li>
          Scan this QR code, or type the setup key by hand.
          {enroll.qrCode && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={enroll.qrCode} alt="QR code for your authenticator app" width={176} height={176} className="mt-3 rounded-xl border border-line bg-white p-2" />
          )}
          <p className="mt-3 break-all rounded-xl bg-paper px-3 py-2 font-mono text-sm" data-testid="mfa-secret">
            {enroll.secret}
          </p>
        </li>
        <li>Enter the 6-digit code it shows to finish.</li>
      </ol>
      <p className="rounded-xl bg-[#fff6e5] px-4 py-3 text-sm text-[#6b4b00]">
        <strong>Save that setup key somewhere safe</strong> (a password manager is ideal). If you lose your phone, the key is how you get your codes back: SamIAm
        can&apos;t recover two-step login for you automatically.
      </p>
      <form action={confirmAction} className="max-w-sm space-y-4">
        <FormMessage state={confirm} />
        <input type="hidden" name="factorId" value={enroll.factorId} />
        <Field label="6-digit code" name="code" autoComplete="one-time-code" maxLength={7} />
        <SubmitButton>Turn on two-step login</SubmitButton>
      </form>
    </div>
  );
}

export function SignOutEverywhere() {
  return (
    <form action={signOutEverywhereAction}>
      <button type="submit" className="rounded-full border border-line px-5 py-2.5 text-sm hover:border-ink">
        Sign out of all devices
      </button>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action] = useActionState(deleteAccountAction, undefined);
  return (
    <details className="text-sm" data-testid="delete-account">
      <summary className="cursor-pointer text-[#8a1c12] underline underline-offset-4">Delete my account</summary>
      <form action={action} className="mt-4 max-w-sm space-y-4">
        <p className="text-muted">
          This permanently deletes your account, characters, conversations and memories. It can&apos;t be undone. Download your data first if you want a copy.
        </p>
        <FormMessage state={state} />
        <Field label="Your password" name="deletePassword" type="password" autoComplete="current-password" />
        <Field label="Type DELETE to confirm" name="deleteConfirm" autoComplete="off" />
        <SubmitButton>Permanently delete my account</SubmitButton>
      </form>
    </details>
  );
}
