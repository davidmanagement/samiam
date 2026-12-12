# API and Infrastructure Cost Report

**Current monthly cost: $0.00** (as of Dec 12, 2026). No paid services, no API keys in use. Chat runs on the free built-in stand-in until a key is added.

| Service | Tier | Used for | Free-tier limits worth knowing | Status |
| --- | --- | --- | --- | --- |
| GitHub (public repo) | Free | Code, issues | n/a | In use |
| GitHub Actions | Free for public repos | CI (lint, types, tests, build, e2e) | Free minutes for public repos | In use |
| GitHub Pages | Free | Static landing page | 1 GB site, soft 100 GB/month bandwidth | In use |
| Supabase | Free | Postgres, Auth | 500 MB DB, 50k monthly active users, project pauses after 1 week without activity, 2 free projects | Not created yet |
| Vercel | Hobby (free) | Hosting the web app | Non-commercial use only (see KNOWN_ISSUES K-9) | Not created yet |
| Browser speech (Web Speech API) | Free, built into browsers | Voice input and read-aloud | Not available in every browser; Chrome's speech recognition is processed by Google | In use |
| PGlite, Playwright, Vitest | Open source | Tests | n/a | In use |

## Estimated AI cost per message (not yet incurred)

List prices per 1M text tokens, as shown on the vendors' pricing pages on Dec 12, 2026: OpenAI **gpt-4.1-mini** $0.40 in / $1.60 out; OpenAI **gpt-4o-mini** $0.15 / $0.60 (OpenAI's model page marks it deprecated); Google **gemini-2.5-flash-lite** (paid tier) $0.10 / $0.40.

Assumptions per user message (estimates, not measured): the reply uses about 1,500 input tokens (character prompt, memories, summary, recent turns) and 200 output tokens. When a key is set, memory extraction adds about 400 in / 60 out. Summaries of older turns add roughly 120 in / 15 out per message on average.

| Model | Reply | + memory and summary | **Per message** | Per 1,000 messages | One user at the 50/day cap for 30 days |
| --- | --- | --- | --- | --- | --- |
| gpt-4.1-mini (default for OpenAI) | $0.00092 | $0.00033 | **≈ $0.0012** | ≈ $1.25 | ≈ $1.87 |
| gpt-4o-mini | $0.00035 | $0.00012 | **≈ $0.0005** | ≈ $0.47 | ≈ $0.70 |
| gemini-2.5-flash-lite (default for Gemini) | $0.00023 | $0.00008 | **≈ $0.0003** | ≈ $0.31 | ≈ $0.47 |
| Built-in stand-in | $0 | $0 | **$0** | $0 | $0 |

- Gemini also has a free tier ($0) with rate limits, but Google's pricing page says free-tier content **is used to improve Google's products**; the paid tier says it is not. For real users' private conversations, use the paid tier (a privacy decision for the founder).
- If a model "thinks" before answering, those tokens are billed as output, so costs rise.
- Every AI reply writes a `usage_transactions` row with tokens and estimated `cost_micros` (millionths of a dollar); memory/summary calls are recorded separately as kind `memory`. Check real costs against the vendor dashboard after the first week.
- Guard rails: an app-wide daily cap (`SAMIAM_DAILY_MESSAGE_CAP`, default 50 replies per user per day), a lower personal cap in Settings, replies capped at 400 output tokens, and a context budget (`SAMIAM_CONTEXT_BUDGET_TOKENS`, default 3,000). Also set a monthly spending limit in the vendor's billing settings.

## Costs that will start in later phases (not committed)

- **Voice/TTS** (Phase 4): per character. The founder's existing ElevenLabs plan may cover early testing.
- **Video avatars** (Phase 7): per minute; typically the most expensive part.
- **Payments** (Phase 5): per-transaction fees only.

Any spend requires founder approval with a hard cap.
