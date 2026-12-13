# Security setup: steps only the owner can do (dashboard and SQL)

Everything in the app is already live. These steps need a dashboard login, so they were NOT done by the assistant. Do them in order; each is independent and the app degrades gracefully until then.
Project ref: `iuzfhnrghvsgmaxkyntb`. Live site: https://samiam-gamma.vercel.app

## 1. Run the SQL (Supabase > SQL Editor > New query > paste file > Run)
Files are in the repo under `database/migrations/`. Run any that are not run yet, in order:
1. `0007_plans_billing.sql` (plans and billing; may already be run; safe to re-run).
2. `0008_security.sql` (this work). Adds the shared rate-limit counter, `delete_my_account()`, fixes the creator-profile privacy leak, and removes logged-out table access. Safe to re-run.

Then run `database/scripts/rls_audit.sql` (read-only; paste each block). Expected: block 1 returns no rows; block 2 only `rate_limits`; block 5 no rows; block 6 shows both `true`. Send the output to the assistant if anything differs.

Until 0008 runs: account deletion falls back to the service role key if set, else asks the user to contact support; rate limits are per server instance only; the creator-profile leak stays open (no creator feature is live yet, so no real data is exposed).

## 2. Supabase dashboard: Authentication
- **Sign In / Providers > Email:** set **Minimum password length = 12**. Keep **Confirm email = ON**. Leave "Secure password change" and "Require current password when updating" OFF: the app already re-checks the current password itself, and turning them on would make the password-change call fail.
- **Multi-Factor:** confirm **TOTP** enrolment and verification are enabled (they are by default and free).
- **URL Configuration:** Site URL = `https://samiam-gamma.vercel.app`. Add `https://samiam-gamma.vercel.app/reset-password` to Redirect URLs. (Needed for the password-reset email link to work.)
- **Emails > Templates > Reset Password (optional, safer):** change the link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`. The app handles this form (server-side token exchange). Without the change the default link also works.
- **Emails > Notifications (if your dashboard shows them):** turn on the security notification emails (password changed, authenticator added or removed, email changed). This is the free way to alert users to account changes.
- **Emails > SMTP Settings: set up a custom SMTP sender.** Supabase's built-in sender only delivers a handful of emails per hour, and only to your own team members' addresses, so sign-up confirmation and password-reset emails will NOT reach real customers until you do. Free options: Resend (3,000/month), Brevo (300/day). Needs a sending domain or address you control: a decision for D.
- **Rate Limits:** because our server calls Supabase on users' behalf, Supabase sees one IP (Vercel's) for many people. Raise "Rate limit for sign-ups and sign-ins" and "token refreshes" (for example to 300 per 5 minutes) so real customers aren't throttled together. The app's own limiter uses each visitor's real IP.
- **Attack Protection > CAPTCHA: do NOT enable yet.** The app does not send CAPTCHA tokens, so enabling it would block every login. Adding Cloudflare Turnstile (free) is a follow-up build: ask for it if bot sign-ups become a problem.
- **Leaked password protection** is a Pro-plan feature (Supabase docs). Not needed: the app does its own free Have I Been Pwned check.

## 3. Vercel (Settings > Environment Variables), optional
| Variable | Why | Notes |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | turns on shared (cross-instance) rate limits and the deletion fallback | Secret, server only. Already needed for the Stripe webhook. Do not add it as a public variable. |
| `SAMIAM_IDLE_TIMEOUT_MINUTES` | default 720 (12 h) | 5 to 43200 |
| `SAMIAM_SESSION_MAX_DAYS` | default 14 | 1 to 90 |
| `SAMIAM_HIBP` | set `off` only to disable the breach check | leave unset |

## 4. If someone loses their authenticator
There are no backup codes. Verify the person out of band (reply from the account email, etc.), then Supabase > Authentication > Users > the user > remove the MFA factor. They can enrol again from Settings.

## 5. Re-check after changes
`curl -sI https://samiam-gamma.vercel.app/ | grep -i -E "content-security|strict-transport|x-frame|referrer|permissions"`
