# Deployment

Everything below uses free tiers. Nothing here requires a credit card.

## 0. What is already live

- **Static landing:** GitHub Pages, deployed by `.github/workflows/pages.yml` on every push to `main` that touches the landing.
- **CI:** `.github/workflows/ci.yml` runs lint, typecheck, unit/DB tests, build and Playwright e2e on every push and pull request.

## 1. Create the free Supabase project (founder, about 10 minutes)

1. Go to https://supabase.com and **Start your project** → sign in with GitHub (`davidmanagement`).
2. **New project**: name `samiam`, choose a region near your users (e.g. East US), set a strong database password and save it in your password manager (do not share it in chat). Plan: **Free**.
3. When it's ready, open **SQL Editor** → **New query**, paste the contents of `database/migrations/0001_initial_schema.sql`, and click **Run**. It should finish with "Success. No rows returned". Then do the same for `database/migrations/0002_character_wizard.sql`, `database/migrations/0003_chat_memory_usage.sql`, `database/migrations/0004_api_grants.sql` and `database/migrations/0005_monthly_budget.sql` (run them in order: 0001 to 0005). 0004 adds explicit table grants, which projects created with automatic API grants off need. 0005 adds `monthly_ai_spend_usd()`, which the monthly AI budget cap uses; without it, real AI replies pause.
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

   Optional: `AI_PROVIDER` (`openai`, `gemini` or `standin`; needed only if both keys are set), `OPENAI_MODEL` / `GEMINI_MODEL` to change models, `SAMIAM_DAILY_MESSAGE_CAP` (default 50 replies per user per day), `SAMIAM_MONTHLY_AI_BUDGET_USD` (global monthly AI budget, default 10; approved cap $10).

   Monthly budget cap: once this month's estimated AI cost across all users reaches `SAMIAM_MONTHLY_AI_BUDGET_USD`, characters stop replying until the 1st of next month (UTC) and show "SamIAm has reached its AI budget for this month". Make sure migrations 0004 and 0005 have been run in Supabase first. Google's budget alerts don't stop charges; this cap does.
3. **Redeploy** (Deployments → ⋯ → Redeploy). The "Demo mode" banner disappears when a real model is active.
4. Send a test message, then check the vendor's usage page and the `usage_transactions` table to confirm cost tracking matches.

Keys are read only on the server. Never put a key in a `NEXT_PUBLIC_` variable, in the repo, or in chat. To turn real AI off again, set `AI_PROVIDER=standin` and redeploy.

For local testing with a key, put it in `apps/web/.env.local` (git-ignored), not in `.env.example`.
