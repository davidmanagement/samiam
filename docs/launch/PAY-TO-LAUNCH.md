# Pay-to-launch checklist

Everything else is built and live. These are the only steps left, in order. Each paid step needs the owner's (D's) explicit OK and is done by D in his own account. Keys are pasted straight into Vercel, never into chat. Prices were checked on the vendors' own pages on Dec 12, 2026.

| # | What D pays for | Cost | Where | What CoS (the assistant) does right after |
| --- | --- | --- | --- | --- |
| 0 | Nothing (free setup) | $0 | Supabase SQL editor; Supabase → Settings → API | Run `database/migrations/0007_plans_billing.sql`, then `0008_security.sql` and `0009_founder_pass.sql`; add `SUPABASE_SERVICE_ROLE_KEY` in Vercel; confirm Settings shows the plan from the database. Needs a signed-in Supabase session (browser) or D pasting the SQL. |
| 1 | **OpenAI API credits** | **$5 minimum** prepaid (OpenAI's default is $10). Turn **auto-reload off**. | https://platform.openai.com/settings/organization/billing | D creates an API key and pastes it into Vercel as `OPENAI_API_KEY` (Production), or lets CoS do it in a signed-in browser. CoS redeploys, sends a test message, confirms "Demo mode" is gone, and checks the cost row matches (~$0.0003 per message on gpt-6-luna). $5 ≈ 15,000 messages. The app's own $10/month cap (`SAMIAM_MONTHLY_AI_BUDGET_USD`) stays on. |
| 2 | **Vercel Pro** | **$20/month** per seat (includes $20 of usage credit) | https://vercel.com/pricing → upgrade team "david-3e61" | Required before taking money: Vercel's Hobby plan is for non-commercial use only. CoS confirms the project still deploys on Pro and sets Vercel spend management to a hard limit. |
| 3 | **Stripe** (sign-up and test mode) | **$0 upfront.** Per payment: 2.9% + $0.30 (US cards) + 0.7% Stripe Billing | https://dashboard.stripe.com/register | In **test mode**, CoS creates the "SamIAm Plus" ($9.99/mo) and "SamIAm Pro" ($24.99/mo) prices, turns on the Customer Portal, adds the webhook (`/api/stripe/webhook`, 4 events), sets `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PLUS`, `STRIPE_PRICE_PRO`, redeploys, and runs a test purchase with card 4242 4242 4242 4242 (upgrade, portal, cancel). Upgrade buttons switch from "Coming soon" to live. |
| 4 | **Stripe live activation** | $0 (same per-payment fees) | Stripe Dashboard → Activate account | Only D can do this: legal business name and EIN (or SSN), business address, bank account for payouts, identity check. CoS then repeats step 3 with live keys and prices and makes one real purchase+refund with D's OK. |
| 5 | Raise the AI budget for paying users (a spend approval, not a purchase) | e.g. $10 → $25/month | Vercel env `SAMIAM_MONTHLY_AI_BUDGET_USD` | With D's OK, CoS raises the global cap. Rule of thumb: about $1.50 per paying subscriber per month keeps every plan inside its allowance. |

## Optional, before or soon after launch

| What | Cost | Why | CoS after |
| --- | --- | --- | --- |
| Custom domain (e.g. a .com or .app) | roughly $10–$20/year (registrar dependent; not verified for a specific name) | Trust and SEO; "vercel.app" looks unfinished | Connect DNS in Vercel, set `NEXT_PUBLIC_SITE_URL`, update Stripe redirect/webhook URLs, resubmit the sitemap in Google Search Console. |
| Support email | $0 with an existing Gmail address; a domain mailbox costs extra | Terms and Privacy promise a way to reach us; account deletion requests go here | Set `NEXT_PUBLIC_CONTACT_EMAIL` and redeploy. |
| Lawyer review of Terms and Privacy | varies | They are assistant-written drafts (D-040) | Apply the edits, bump the "last updated" date. |

## Later, when usage grows

| What | Cost | Trigger | CoS after |
| --- | --- | --- | --- |
| ElevenLabs Pro (voice) | $99/month for 600,000 credits (Creator, current: $22/month for 121,000) | Paid users' read-aloud regularly hits the restricted key's 30,000-credit monthly cap (they silently fall back to the browser voice) | Raise the key's credit limit to match, keep per-plan daily caps. |
| Supabase Pro | $25/month (not re-verified today) | Free tier limits (500 MB database, project pausing) or need for daily backups | Upgrade, confirm backups. |

## Not needed

- No Stripe monthly fee, no setup fee.
- No Gemini prepay (OpenAI is the default; Gemini remains available as a backup provider).

## Cash-flow rule and \$0 alternatives (D-042 to D-044, Dec 12, 2026)

The owner has no spare funds right now. Recommended order, from docs/launch/REVENUE-PATHS.md:
1. Don't pay anything until money in hand covers about three months of the fixed costs above.
2. Sources of that money or cost cover, all \$0 to try: the Founding Member Pass (needs redemption built first), the ElevenLabs Startup Grant, Microsoft for Startups Azure credits, and a free no-training AI endpoint via `OPENAI_BASE_URL` for the beta.
3. Stripe activation is free and can be done any time D has ten minutes.
