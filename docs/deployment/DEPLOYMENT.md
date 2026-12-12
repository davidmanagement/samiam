# Deployment

Everything below uses free tiers. Nothing here requires a credit card.

## 0. What is already live

- **Static landing:** GitHub Pages, deployed by `.github/workflows/pages.yml` on every push to `main` that touches the landing.
- **CI:** `.github/workflows/ci.yml` runs lint, typecheck, unit/DB tests, build and Playwright e2e on every push and pull request.

## 1. Create the free Supabase project (founder, about 10 minutes)

1. Go to https://supabase.com and **Start your project** → sign in with GitHub (`davidmanagement`).
2. **New project**: name `samiam`, choose a region near your users (e.g. East US), set a strong database password and save it in your password manager (do not share it in chat). Plan: **Free**.
3. When it's ready, open **SQL Editor** → **New query**, paste the contents of `database/migrations/0001_initial_schema.sql`, and click **Run**. It should finish with "Success. No rows returned". Then do the same for `database/migrations/0002_character_wizard.sql` (run them in this order; the character wizard needs both).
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
