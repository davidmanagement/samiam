# Deployment

Everything below uses free tiers. Nothing here requires a credit card.

## 0. What is already live

- **Static landing:** GitHub Pages, deployed by `.github/workflows/pages.yml` on every push to `main` that touches the landing.
- **CI:** `.github/workflows/ci.yml` runs lint, typecheck, unit/DB tests, build and Playwright e2e on every push and pull request.

## 1. Create the free Supabase project (founder, about 10 minutes)

1. Go to https://supabase.com and **Start your project** → sign in with GitHub (`davidmanagement`).
2. **New project**: name `samiam`, choose a region near your users (e.g. East US), set a strong database password and save it in your password manager (do not share it in chat). Plan: **Free**.
3. When it's ready, open **SQL Editor** → **New query**, paste the contents of `database/migrations/0001_initial_schema.sql`, and click **Run**. It should finish with "Success. No rows returned". Then do the same for `database/migrations/0002_character_wizard.sql`, `database/migrations/0003_chat_memory_usage.sql`, `database/migrations/0004_api_grants.sql`, `database/migrations/0005_monthly_budget.sql` and `database/migrations/0006_tts_usage.sql` (run them in order: 0001 to 0006). 0004 adds explicit table grants, which projects created with automatic API grants off need. 0005 adds `monthly_ai_spend_usd()`, which the monthly AI budget cap uses; without it, real AI replies pause. 0006 adds `reserve_tts_chars()`, which records ElevenLabs read-aloud usage for the per-user daily voice cap; without it, the voice still works but the cap is only kept in server memory (best effort).
4. **Authentication → Sign In / Providers → Email**: keep Email enabled. For the private beta you may leave **Confirm email** on (the app shows "Check your email to confirm"), or turn it off for faster testing.
5. **Authentication → URL Configuration**: set **Site URL** to your Vercel URL from step 2 (you can come back to this).
6. **Project Settings → API**: copy the **Project URL** and the **anon public** key. Never use the `service_role` key in the web app.

## 2. Create the free Vercel project (founder, about 5 minutes)

1. Go to https://vercel.com/signup → **Continue with GitHub** → Hobby (free).
2. **Add New… → Project** → import `davidmanagement/samiam`.
3. **Root Directory:** `apps/web` (Vercel detects the npm workspace and installs from the repo root). Framework: Next.js. Leave build settings as defaults.
4. **Environment Variables** (Production and Preview):

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL from Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key from Supabase |
| `SAMIAM_BACKEND` | `supabase` |

5. **Deploy.** Then put the resulting URL into Supabase's Site URL (step 1.5).

Note: Vercel Hobby is for non-commercial use. Before SamIAm takes payments, move to Vercel Pro or another host (see docs/KNOWN_ISSUES.md K-9).

## 3. Local development

~~~bash
npm install
npm run dev                  # local dev store, no keys needed
# or, to use Supabase locally:
cp .env.example apps/web/.env.local   # then fill in the two NEXT_PUBLIC_SUPABASE_* values
~~~

## 4. Verifying a deployment

~~~bash
npm run verify               # lint, typecheck, unit + DB tests, build, e2e (local store)
~~~

After Supabase is connected, run the e2e suite against it once: set the Supabase variables plus `SAMIAM_BACKEND=supabase`, turn **Confirm email** off temporarily, then `npm run build && npx playwright test`.

## 5. Static landing (GitHub Pages)

Built with `PAGES_BASE_PATH=/samiam npm run build:landing` and published from `apps/landing/out` by the Pages workflow. For a custom domain later, set `PAGES_BASE_PATH` to empty and add a CNAME.

## 6. Turn on real AI replies (add a key)

Until a key is set, chat uses the free built-in stand-in and the chat page says "Demo mode". To switch on a real model:

1. Get a key (this is the step that can cost money, so set a spending limit first):
   - **OpenAI:** https://platform.openai.com → Settings → Billing: add a payment method and set a **monthly budget limit** (for example $10). Then API keys → **Create new secret key**.
   - **Google Gemini:** https://aistudio.google.com → **Get API key**. The free tier costs $0 but Google may use the content to improve its products; for real users, enable billing (paid tier) and set a budget alert in Google Cloud Billing.
2. In Vercel → Project → **Settings → Environment Variables** (Production and Preview), add **one** of:

| Name | Value |
| --- | --- |
| `OPENAI_API_KEY` | your OpenAI secret key |
| `GEMINI_API_KEY` | your Gemini API key |

   Optional: `SAMIAM_AI_PROVIDER` (or `AI_PROVIDER`: `openai`, `gemini` or `standin`; needed only if both keys are set), `OPENAI_MODEL` (default `gpt-6-luna`) / `GEMINI_MODEL` to change models, `OPENAI_REASONING_EFFORT` (default `none`), `SAMIAM_DAILY_MESSAGE_CAP` (optional ceiling for everyone; plans set the daily allowance, D-037), `SAMIAM_MONTHLY_AI_BUDGET_USD` (global monthly AI budget, default 10; approved cap $10).

   Monthly budget cap: once this month's estimated AI cost across all users reaches `SAMIAM_MONTHLY_AI_BUDGET_USD`, characters stop replying until the 1st of next month (UTC) and show "SamIAm has reached its AI budget for this month". Make sure migrations 0004 and 0005 have been run in Supabase first. Google's budget alerts don't stop charges; this cap does.
3. **Redeploy** (Deployments → ⋯ → Redeploy). The "Demo mode" banner disappears when a real model is active.
4. Send a test message, then check the vendor's usage page and the `usage_transactions` table to confirm cost tracking matches.

Keys are read only on the server. Never put a key in a `NEXT_PUBLIC_` variable, in the repo, or in chat. To turn real AI off again, set `SAMIAM_AI_PROVIDER=standin` and redeploy.

For local testing with a key, put it in `apps/web/.env.local` (git-ignored), not in `.env.example`.

## 7. Turn on the ElevenLabs voice (optional)

Without an ElevenLabs key, read-aloud and the character-page voice preview use the browser's built-in speech. With a key, the server speaks replies with ElevenLabs (model `eleven_flash_v2_5`) through `POST /api/tts`; if ElevenLabs is unconfigured, errors, or the user hits the daily cap, the browser silently falls back to its own speech.

1. In ElevenLabs, create a **restricted** API key with only the Text to Speech permission, and set a **monthly credit limit** on the key. The key's credit limit is the hard cap on ElevenLabs usage.
2. In Vercel → Project → **Settings → Environment Variables** (Production and Preview), add:

| Name | Value |
| --- | --- |
| `ELEVENLABS_API_KEY` | the restricted ElevenLabs API key (server only) |
| `ELEVENLABS_VOICE_ID` | optional; defaults to `IvBUqsKQhksA0kTIJtVp` (the founder's own authorized "David" voice) |
| `SAMIAM_TTS_DAILY_CHARS_PER_USER` | optional; per-user daily text-to-speech character cap, default 3000 (0 turns the server voice off) |

3. Run migration `database/migrations/0006_tts_usage.sql` in Supabase so the daily cap is enforced in the database.
4. **Redeploy**, log in, and press **Listen** on a reply.

The key is only read on the server and is never sent to the browser. Never put it in a `NEXT_PUBLIC_` variable, the repo, or chat.

## 8. Plans and payments (Stripe)

Plans are defined in `packages/payments/src/plans.ts` (D-037). Payments stay off (paid buttons say "Coming soon") until every variable below is set (D-038).

1. Run `database/migrations/0007_plans_billing.sql` in the Supabase SQL editor (safe to run twice). It adds the plan functions and lets only the server's service role write subscriptions.
2. In Supabase → Project Settings → API, copy the **service_role** key. In Vercel add `SUPABASE_SERVICE_ROLE_KEY` (server only; never `NEXT_PUBLIC_`). It is used by the Stripe webhook, the shared rate limiter and Founding Member Pass redemption.
3. In Stripe (test mode first): create a product "SamIAm Plus" with a recurring monthly price of $9.99 and "SamIAm Pro" at $24.99. Copy the two price IDs (`price_...`).
4. Stripe → Settings → Billing → **Customer portal**: turn it on; allow cancel, update payment method, and switching between the two prices.
5. Stripe → Developers → Webhooks → **Add endpoint** `https://<site>/api/stripe/webhook` with events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. Copy the signing secret (`whsec_...`).
6. In Vercel add:

| Name | Value |
| --- | --- |
| `STRIPE_SECRET_KEY` | `sk_test_...` (later `sk_live_...`) or a restricted key |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` |
| `STRIPE_PRICE_PLUS` | Plus price ID |
| `STRIPE_PRICE_PRO` | Pro price ID |
| `NEXT_PUBLIC_SITE_URL` | optional; the public URL used for Stripe redirects and metadata (default https://samiam-gamma.vercel.app) |
| `NEXT_PUBLIC_FOUNDER_PASS_URL` | optional; https link to the Founding Member Pass product. Empty hides the pass card on /pricing. Set only after the owner approves the listing and redemption ships (D-042) |
| `OPENAI_BASE_URL` | optional; https OpenAI-compatible endpoint (D-043), e.g. a free tier. Empty = OpenAI itself |
| `NEXT_PUBLIC_CONTACT_EMAIL` | optional; support address shown on Contact, Terms and Privacy |

7. Redeploy. Buy Plus with Stripe's test card 4242 4242 4242 4242; Settings should show "Plus" within seconds. Cancel in Manage billing and confirm the plan returns to Free at period end.
8. Going live repeats steps 3–6 with live-mode keys and prices.

## Founding Member Pass (optional, D-051)
Run `database/migrations/0009_founder_pass.sql`, then set `GUMROAD_FOUNDER_PRODUCT_ID` (server only, from the Gumroad product's license-key section) next to `SUPABASE_SERVICE_ROLE_KEY`. Settings then shows the redeem form. `NEXT_PUBLIC_FOUNDER_PASS_URL` separately controls the card on /pricing. Full steps: docs/launch/GUMROAD-FOUNDER-PASS.md.
