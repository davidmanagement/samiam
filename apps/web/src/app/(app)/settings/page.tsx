import type { Metadata } from "next";
import { signOutAction } from "@/app/actions/auth";
import { getBackend } from "@/lib/server/backend";
import { requireContext } from "@/lib/server/session";
import { formatPrice } from "@samiam/payments";
import { PlanCards } from "@/components/plan-cards";
import { globalDailyCap, startOfUtcDay } from "@/lib/server/ai";
import { dateLabel } from "@/lib/server/pass";
import { passesEnabled, paymentsEnabled, planFor } from "@/lib/server/plan";
import { PassForm } from "./pass-form";
import { LimitForm } from "./limit-form";
import { SecuritySection } from "./security-section";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Settings" };

const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  trialing: "Trial",
  past_due: "Payment issue: please update your card in Manage billing",
  canceled: "Canceled",
  incomplete: "Incomplete",
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ billing?: string }> }) {
  const { billing } = await searchParams;
  const ctx = await requireContext();
  const { user } = ctx;
  const backend = getBackend();
  const mode = backend.mode;
  const plan = await planFor(ctx);
  const subscription = await backend.data.getSubscription(ctx).catch(() => null);
  const usedToday = await backend.data.countChatUsageSince(ctx, startOfUtcDay(new Date())).catch(() => 0);
  const planCap = Math.min(plan.limits.messagesPerDay, globalDailyCap());
  const paymentsOn = paymentsEnabled();
  const passOn = passesEnabled();
  const pass = passOn ? await backend.passes!.summary(user.id).catch(() => null) : null;
  const passActive = pass?.status === "active";
  const paidSubscription = Boolean(subscription && subscription.plan !== "free" && subscription.status !== "canceled");
  return (
    <div className="max-w-4xl space-y-8">
      <h1 className="font-display text-4xl">Settings</h1>

      <section className="rounded-3xl border border-line bg-white p-6 sm:p-8">
        <h2 className="text-lg font-medium">Profile</h2>
        <div className="mt-6">
          <ProfileForm displayName={user.displayName} />
        </div>
      </section>

      <section id="plan" className="rounded-3xl border border-line bg-white p-6 sm:p-8" data-testid="plan-section">
        <h2 className="text-lg font-medium">Plan and billing</h2>
        {billing === "success" && (
          <p role="status" className="mt-4 rounded-2xl bg-accent-soft px-4 py-3 text-sm">
            Thank you! Your payment went through. Your new plan appears here as soon as Stripe confirms it, usually within a few seconds; refresh if needed.
          </p>
        )}
        {billing === "error" && (
          <p role="status" className="mt-4 rounded-2xl bg-[#fdecea] px-4 py-3 text-sm text-[#8a1c12]">
            We couldn&apos;t reach the payment service. You haven&apos;t been charged; please try again in a moment.
          </p>
        )}
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted">Current plan</dt>
          <dd data-testid="current-plan">
            {plan.name} (
            {passActive && !paidSubscription ? "Founding Member Pass" : formatPrice(plan.monthlyPriceCents) + (plan.monthlyPriceCents ? " / month" : "")})
          </dd>
          {subscription && subscription.plan !== "free" && (
            <>
              <dt className="text-muted">Subscription</dt>
              <dd>
                {STATUS_LABEL[subscription.status] ?? subscription.status}
                {subscription.currentPeriodEnd && subscription.status !== "canceled"
                  ? " · renews " + new Date(subscription.currentPeriodEnd).toLocaleDateString("en-US", { dateStyle: "medium" })
                  : ""}
              </dd>
            </>
          )}
          <dt className="text-muted">AI replies today</dt>
          <dd data-testid="replies-today">
            {usedToday} of {planCap}
          </dd>
          <dt className="text-muted">Voice read-aloud</dt>
          <dd>{plan.limits.voiceCharsPerDay.toLocaleString("en-US")} characters a day</dd>
        </dl>
        {subscription?.customerRef && paymentsOn && (
          <form method="post" action="/api/billing/portal" className="mt-6">
            <button type="submit" className="rounded-full border border-line px-5 py-2.5 text-sm hover:border-ink">
              Manage billing
            </button>
          </form>
        )}
        {passOn && (
          <div id="pass" className="mt-6 rounded-2xl border border-line bg-paper p-5" data-testid="pass-section">
            <h3 className="font-medium">Founding Member Pass</h3>
            {passActive && pass ? (
              <p className="mt-2 text-sm" data-testid="pass-active">
                Active: Plus until {dateLabel(pass.expiresAt)}. It doesn&apos;t renew by itself; after that date you return to the Free plan unless you subscribe.
              </p>
            ) : (
              <>
                {pass?.status === "expired" && <p className="mt-2 text-sm text-muted">Your Founding Member Pass ended on {dateLabel(pass.expiresAt)}.</p>}
                {pass?.status === "revoked" && <p className="mt-2 text-sm text-muted">Your Founding Member Pass was ended because the purchase was refunded or disputed.</p>}
                <p className="mb-4 mt-2 text-sm text-muted">Bought a pass? Paste the license key from your Gumroad receipt to start your 12 months of Plus.</p>
                <PassForm />
              </>
            )}
          </div>
        )}
        <div className="mt-8">
          <PlanCards current={plan.id} signedIn paymentsOn={paymentsOn} />
        </div>
      </section>

      <section className="rounded-3xl border border-line bg-white p-6 sm:p-8">
        <h2 className="text-lg font-medium">Usage</h2>
        <div className="mt-6">
          <LimitForm value={user.dailyMessageCap} max={planCap} />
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

      <SecuritySection ctx={ctx} />

      <section className="rounded-3xl border border-line bg-white p-6 sm:p-8">
        <h2 className="text-lg font-medium">Privacy and safety</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted">
          <li>Your characters and conversations are private unless you choose to publish them.</li>
          <li>You can view and delete anything a character remembers about you from its Memories page.</li>
          <li>Every character is labeled as AI and will say so if asked.</li>
          <li>Accounts are for adults 18 and over during early access.</li>
          <li>You can download all your data or delete your account yourself under Security above.</li>
        </ul>
      </section>
    </div>
  );
}
