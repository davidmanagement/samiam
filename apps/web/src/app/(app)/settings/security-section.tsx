import Link from "next/link";
import { getBackend } from "@/lib/server/backend";
import type { AuthedContext } from "@/lib/server/backend";
import { ChangePasswordForm, DeleteAccountForm, MfaPanel, SignOutEverywhere } from "./security-forms";

export async function SecuritySection({ ctx }: { ctx: AuthedContext }) {
  const factors = await getBackend().auth.mfaFactors(ctx.tokens).catch(() => []);
  const enabled = factors.some((f) => f.verified);
  return (
    <section id="security" className="rounded-3xl border border-line bg-white p-6 sm:p-8" data-testid="security-section">
      <h2 className="text-lg font-medium">Security</h2>
      <p className="mt-1 text-sm text-muted">
        Learn how we protect your account on our{" "}
        <Link href="/security" className="underline underline-offset-4">
          Security page
        </Link>
        .
      </p>

      <h3 className="mt-8 font-medium">Two-step login</h3>
      <div className="mt-3">
        <MfaPanel enabled={enabled} />
      </div>

      <h3 className="mt-10 font-medium">Change password</h3>
      <div className="mt-3 max-w-sm">
        <ChangePasswordForm email={ctx.user.email} />
      </div>

      <h3 className="mt-10 font-medium">Devices</h3>
      <p className="mt-1 text-sm text-muted">Ends every login on every device, including this one.</p>
      <div className="mt-3">
        <SignOutEverywhere />
      </div>

      <h3 className="mt-10 font-medium">Your data</h3>
      <p className="mt-1 text-sm text-muted">Download everything SamIAm stores about you, or delete your account for good.</p>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <a href="/api/account/export" download className="rounded-full border border-line px-5 py-2.5 text-sm hover:border-ink" data-testid="export-link">
          Download my data (JSON)
        </a>
      </div>
      <div className="mt-6">
        <DeleteAccountForm />
      </div>
    </section>
  );
}
