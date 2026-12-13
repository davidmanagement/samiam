import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { readPendingMfa } from "@/lib/server/session";
import { VerifyForm } from "./verify-form";

export const metadata: Metadata = { title: "Two-step login", robots: { index: false } };

export default async function VerifyPage() {
  if (!(await readPendingMfa())) redirect("/login");
  return (
    <AuthShell title="Two-step login" subtitle="Enter the 6-digit code from your authenticator app.">
      <VerifyForm />
    </AuthShell>
  );
}
