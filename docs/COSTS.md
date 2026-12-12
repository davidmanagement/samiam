# API and Infrastructure Cost Report

**Current monthly cost: $0.00** (as of Dec 12, 2026). No paid services, no API keys in use. Chat runs on the free built-in stand-in until a key is added.

**Approved AI budget:** on Dec 12, 2026 the founder approved Gemini's paid tier capped at **$10 per month**. The cap is enforced by the app (see "Monthly AI budget cap" below).

| Service | Tier | Used for | Free-tier limits worth knowing | Status |
| --- | --- | --- | --- | --- |
| GitHub (public repo) | Free | Code, issues | n/a | In use |
| GitHub Actions | Free for public repos | CI (lint, types, tests, build, e2e) | Free minutes for public repos | In use |
| GitHub Pages | Free | Static landing page | 1 GB site, soft 100 GB/month bandwidth | In use |
| Supabase | Free | Postgres, Auth | 500 MB DB, 50k monthly active users, project pauses after 1 week without activity, 2 free projects | Project created |
| Vercel | Hobby (free) | Hosting the web app | Non-commercial use only (see KNOWN_ISSUES K-9); Pro needed before charging (PAY-TO-LAUNCH) | In use |
| Browser speech (Web Speech API) | Free, built into browsers | Voice input and read-aloud | Not available in every browser; Chrome's speech recognition is processed by Google | In use |
| PGlite, Playwright, Vitest | Open source | Tests | n/a | In use |

## Estimated AI cost per message (not yet incurred)

List prices per 1M text tokens, as shown on the vendors' pricing pages on Dec 12, 2026: OpenAI **gpt-6-luna** (default since D-036) $0.10 in / $0.50 out; OpenAI **gpt-4.1-mini** (listed as deprecated) $0.40 in / $1.60 out; OpenAI **gpt-4o-mini** $0.15 / $0.60 (OpenAI's model page marks it deprecated); Google **gemini-2.5-flash-lite** (paid tier) $0.10 / $0.40.

Assumptions per user message (estimates, not measured): the reply uses about 1,500 input tokens (character prompt, memories, summary, recent turns) and 200 output tokens. When a key is set, memory extraction adds about 400 in / 60 out. Summaries of older turns add roughly 120 in / 15 out per message on average.

| Model | Reply | + memory and summary | **Per message** | Per 1,000 messages | One user at the 50/day cap for 30 days |
| --- | --- | --- | --- | --- | --- |
| gpt-6-luna (default for OpenAI, D-036) | $0.00025 | $0.00009 | **≈ $0.00034** | ≈ $0.34 | ≈ $0.51 |
| gpt-4.1-mini (previous default) | $0.00092 | $0.00033 | **≈ $0.0012** | ≈ $1.25 | ≈ $1.87 |
| gpt-4o-mini | $0.00035 | $0.00012 | **≈ $0.0005** | ≈ $0.47 | ≈ $0.70 |
| gemini-2.5-flash-lite (default for Gemini) | $0.00023 | $0.00008 | **≈ $0.0003** | ≈ $0.31 | ≈ $0.47 |
| Built-in stand-in | $0 | $0 | **$0** | $0 | $0 |

- Gemini also has a free tier ($0) with rate limits, but Google's pricing page says free-tier content **is used to improve Google's products**; the paid tier says it is not. For real users' private conversations, use the paid tier (a privacy decision for the founder).
- If a model "thinks" before answering, those tokens are billed as output, so costs rise.
- Every AI reply writes a `usage_transactions` row with tokens and estimated `cost_micros` (millionths of a dollar); memory/summary calls are recorded separately as kind `memory`. Check real costs against the vendor dashboard after the first week.
- Guard rails: an app-wide daily cap (`SAMIAM_DAILY_MESSAGE_CAP`, default 50 replies per user per day), a lower personal cap in Settings, replies capped at 400 output tokens, and a context budget (`SAMIAM_CONTEXT_BUDGET_TOKENS`, default 3,000). Also set a monthly spending limit in the vendor's billing settings.

## Monthly AI budget cap (D-031)

- `SAMIAM_MONTHLY_AI_BUDGET_USD` (default **10**) is a global cap on estimated AI spend for the calendar month (UTC), across all users.
- Before calling a real AI provider, the app totals this month's recorded cost from `usage_transactions` (stored `cost_micros`, or token counts x the prices in the table above when no cost was stored).
- At or over the cap, no provider is called. Users see: "SamIAm has reached its AI budget for this month, so characters are resting until <first day of next month>." The app never swaps in stand-in replies that pretend to be the AI. If the total can't be read, real AI pauses.
- Supabase: `public.monthly_ai_spend_usd()` (migration `0005_monthly_budget.sql`) returns only the app-wide total, because row-level security hides other users' usage rows.
- Google Cloud billing budgets only alert; they don't stop charges. This app cap is the hard stop. It is checked per turn, so a few simultaneous turns can overshoot by a small amount.
- $10 at about $0.0003 per Gemini message covers roughly 30,000 messages a month.

## Costs that will start in later phases (not committed)

- **Voice/TTS** (D-032): read-aloud and voice previews use ElevenLabs with the founder's own authorized "David" voice and the cheapest model, `eleven_flash_v2_5`. This draws on credits already included in the founder's existing **ElevenLabs Creator plan**, so it adds no new subscription; once the plan's monthly credits run out, ElevenLabs stops or charges overage depending on the plan settings, and the app falls back to free browser speech.
  - Hard cap: use a **restricted API key** (Text to Speech only) with a **monthly credit limit** set on the key. The app cannot exceed what that key allows.
  - App cap: `SAMIAM_TTS_DAILY_CHARS_PER_USER` (default **3000** characters per user per UTC day), enforced on the server and recorded in `usage_transactions` (kind `voice`, cost 0, so it doesn't count toward the $10 AI budget). Each request is limited to 600 characters. Needs migration 0006 for database-backed counting; without it the cap is kept in server memory only.
  - Check actual credit use on the ElevenLabs usage page after the first week.
- **Video avatars** (Phase 7): per minute; typically the most expensive part.
- **Payments** (Phase 5): per-transaction fees only.

Any spend requires founder approval with a hard cap.

## Plans and gross margin (D-037)

Prices and allowances live in `packages/payments/src/plans.ts`.

| Plan | Price | Replies/day | Voice chars/day | Per-user AI ceiling/month | Worst-case cost/month* | Worst-case margin | Expected margin** |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Free | $0 | 25 | 300 | $0.30 | ≈ $0.66 | n/a | n/a (≈ $0.10 expected) |
| Plus | $9.99 | 150 | 1,500 | $2.50 | ≈ $4.96 | ≥ 50% | ≈ 87% |
| Pro | $24.99 | 500 | 3,000 | $6.00 | ≈ $10.80 | ≥ 57% | ≈ 88% |

\* AI at the per-user ceiling + ElevenLabs Flash at the API list price of $0.04 per 1,000 characters for 30 full days + Stripe (2.9% + $0.30 per charge, plus 0.7% Billing). \*\* Users using about 20% of their allowances, gpt-6-luna at ≈ $0.00034 per message.

Fixed costs once charging money (see `docs/launch/PAY-TO-LAUNCH.md`): Vercel Pro $20/month (required for commercial use), OpenAI usage (prepaid, from $5), ElevenLabs plan (currently the founder's Creator plan, $22/month). Break-even on fixed costs: about 3 Plus subscribers.
