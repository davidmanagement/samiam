import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { getCurrentContext } from "@/lib/server/session";
import { SignUpForm } from "./signup-form";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignUpPage() {
  if (await getCurrentContext()) redirect("/dashboard");
  return (
    <AuthShell title="Create your account" subtitle="Free during early access. Takes under a minute.">
      <SignUpForm />
    </AuthShell>
  );
}
