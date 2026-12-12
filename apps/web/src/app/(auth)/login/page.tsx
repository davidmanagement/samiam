import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { getCurrentContext } from "@/lib/server/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage() {
  if (await getCurrentContext()) redirect("/dashboard");
  return (
    <AuthShell title="Welcome back" subtitle="Log in to your characters.">
      <LoginForm />
    </AuthShell>
  );
}
