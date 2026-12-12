# SamIAm Roadmap

Stages are independently testable. A stage is "done" only when its acceptance tests pass in CI.

| Phase | Name | Scope | Status |
| --- | --- | --- | --- |
| 1 | Foundation | Monorepo, provider interfaces, Postgres schema + RLS, auth abstraction (local + Supabase), landing, sign-up/log-in, dashboard, settings, CI, static landing on GitHub Pages | **Done (Dec 12, 2026)** |
| 2 | Character creator | 7-step wizard (name, look, voice, personality, story, behavior, review), preset avatars + color options, preset voices with browser preview, content-safety checks, list/view/edit/delete, saved via local or Supabase adapter | **Done (Dec 12, 2026)** |
| 3 | AI interaction | Text chat with saved characters (streaming), free stand-in model plus OpenAI and Gemini adapters chosen by env, honesty rules, input and output safety, persistent memory with view/delete, token-budget context with summaries, browser voice input and read-aloud, usage tracking and a daily message cap | **Done (Dec 12, 2026)** — real-model replies switch on when a key is added |
| 4 | Voice | TTS replies and push-to-talk input through the voice-engine interface, per-character voices, cost caps | Planned |
| 5 | Payments + credits | Free tier, subscription and credit packs via the payments interface, usage ledger, unit-economics dashboard. Needs founder approval for pricing and provider | Planned |
| 6 | Creator marketplace | Publish flow with review, public character pages, creator profiles, revenue split, moderation tools | Planned |
| 7 | Enterprise + real-time video | Branded representatives, org accounts, embeddable widget, real-time video avatars, analytics | Planned |

## 30/60/90-day targets (from the mandate)

- **30 days:** working MVP with one functioning character, creation, text + voice, auth, initial payments, internal testing.
- **60 days:** private beta with 25-50 testers, usage and cost analysis.
- **90 days:** public-launch readiness, first paying customers, documented acquisition plan.

## Phase 3 acceptance (met)

- [x] Conversation list, chat page and persistent history (local and Supabase adapters; migration 0003)
- [x] ai-engine provider interface with streaming: free deterministic stand-in, OpenAI and Gemini adapters (unit-tested against mocked HTTP), selected by env
- [x] character-engine chat prompt with honesty rules always on; input safety (block, crisis support, under-18 notice) and an output-safety hook
- [x] memory-engine: fact extraction (heuristic, or model-backed with a key), relevant-memory recall, token-budget context with summaries of older turns; users can view and delete memories
- [x] Voice: speech-to-text input and read-aloud through voice-engine interfaces, disabled with an explanation when the browser lacks them
- [x] Usage transaction per AI reply (tokens and estimated cost; $0 for the stand-in) and a per-user daily message cap
- [x] Wizard stepper: completed steps readable
- [x] Unit, DB and desktop + mobile e2e tests; CI green
- [ ] A real OpenAI or Gemini reply (blocked: no API key yet; see DEPLOYMENT section 6)
- [ ] Supabase adapter exercised against a live project (K-1)

## Phase 2 acceptance (met)

- [x] Create a character through the wizard (name, look, voice with preview, personality sliders + presets, background, behavior, review)
- [x] List, view, edit and delete characters; owner-only access
- [x] AI label and fictional/consent rules enforced in UI, server validation and the database
- [x] Content-safety checks on every free-text field, with minors-related safeguards
- [x] Local and Supabase adapters (migration 0002 adds the wizard fields and an atomic save function)
- [x] Unit, DB and desktop + mobile e2e tests; CI green
- [ ] Supabase adapter exercised against a live project (blocked on the founder creating the free project; see KNOWN_ISSUES K-1)

## Phase 1 acceptance (met)

- [x] Public repo with monorepo layout and provider-interface packages
- [x] Supabase-ready migration with RLS, verified against real Postgres (PGlite) in tests
- [x] Auth abstraction; local dev store when Supabase env vars are missing
- [x] Landing, sign-up, log-in, protected dashboard with "Create character" placeholder, settings; mobile-responsive
- [x] Lint, typecheck, unit/DB tests, build and Playwright e2e passing
- [x] Static landing deployed to GitHub Pages
