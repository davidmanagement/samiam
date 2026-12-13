import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { getCurrentContext } from "@/lib/server/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

const NOTICES: Record<string, string> = {
  idle: "You were signed out after a period of inactivity. Please log in again.",
  expired: "Your session ended. Please log in again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reason?: string; reset?: string }> }) {
  if (await getCurrentContext()) redirect("/dashboard");
  const { reason, reset } = await searchParams;
  const notice = reset === "1" ? "Your password was updated. Log in with the new one." : reason ? NOTICES[reason] : undefined;
  return (
    <AuthShell title="Welcome back" subtitle="Log in to your characters.">
      <LoginForm notice={notice} />
    </AuthShell>
  );
}
