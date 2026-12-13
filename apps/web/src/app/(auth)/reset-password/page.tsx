import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { getBackend } from "@/lib/server/backend";
import { readRecovery } from "@/lib/server/session";
import { RecoveryHandler } from "./recovery-handler";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPasswordPage() {
  const tokens = await readRecovery();
  if (!tokens) {
    return (
      <AuthShell title="Reset your password" subtitle="Checking your reset link…">
        <RecoveryHandler />
      </AuthShell>
    );
  }
  const needsCode = (await getBackend().auth.mfaFactors(tokens)).some((f) => f.verified);
  return (
    <AuthShell title="Choose a new password" subtitle="Pick something long. A few unrelated words works well.">
      <ResetForm needsCode={needsCode} />
    </AuthShell>
  );
}
