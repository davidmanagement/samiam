import type { Metadata } from "next";
import { signOutAction } from "@/app/actions/auth";
import { getBackend } from "@/lib/server/backend";
import { requireContext } from "@/lib/server/session";
import { globalDailyCap } from "@/lib/server/ai";
import { LimitForm } from "./limit-form";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { user } = await requireContext();
  const mode = getBackend().mode;
  return (
    <div className="max-w-2xl space-y-8">
      <h1 className="font-display text-4xl">Settings</h1>

      <section className="rounded-3xl border border-line bg-white p-6 sm:p-8">
        <h2 className="text-lg font-medium">Profile</h2>
        <div className="mt-6">
          <ProfileForm displayName={user.displayName} />
        </div>
      </section>

      <section className="rounded-3xl border border-line bg-white p-6 sm:p-8">
        <h2 className="text-lg font-medium">Usage</h2>
        <div className="mt-6">
          <LimitForm value={user.dailyMessageCap} max={globalDailyCap()} />
        </div>
      </section>

      <section className="rounded-3xl border border-line bg-white p-6 sm:p-8">
        <h2 className="text-lg font-medium">Account</h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted">Email</dt>
          <dd>{user.email}</dd>
          <dt className="text-muted">Member since</dt>
          <dd>{new Date(user.createdAt).toLocaleDateString("en-US", { dateStyle: "long" })}</dd>
          <dt className="text-muted">Account storage</dt>
          <dd>{mode === "local" ? "Local development store" : "Supabase"}</dd>
        </dl>
        <form action={signOutAction} className="mt-6">
          <button type="submit" className="rounded-full border border-line px-5 py-2.5 text-sm hover:border-ink">
            Sign out
          </button>
        </form>
      </section>

      <section className="rounded-3xl border border-line bg-white p-6 sm:p-8">
        <h2 className="text-lg font-medium">Privacy and safety</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted">
          <li>Your characters and conversations are private unless you choose to publish them.</li>
          <li>You can view and delete anything a character remembers about you from its Memories page.</li>
          <li>Every character is labeled as AI and will say so if asked.</li>
          <li>Accounts are for adults 18 and over during early access.</li>
        </ul>
      </section>
    </div>
  );
}
