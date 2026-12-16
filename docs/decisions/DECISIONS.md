# Technical Decision Log

Format: what changed · why · expected benefit · downside · reversible?

### D-001 · New repo `davidmanagement/samiam` instead of retrofitting the personal site
- **Why:** the existing GitHub Pages site hosts other products and the Humility Code page; a full-stack app can't run on Pages anyway.
- **Benefit:** clean history, independent CI/deploys, no risk to the live site.
- **Downside:** one more repo to maintain.
- **Reversible:** yes.

### D-002 · npm workspaces monorepo (no Turborepo/Nx yet)
- **Why:** smallest tool that works; Node ships npm.
- **Benefit:** zero extra tooling or cost; packages are plain TypeScript consumed via `transpilePackages`.
- **Downside:** no build caching across packages.
- **Reversible:** yes, Turborepo can be added on top later.

### D-003 · Next.js 15 App Router + React 19 + Tailwind CSS 4 + TypeScript
- **Why:** mandate stack; server actions keep auth logic on the server.
- **Benefit:** one deployable for UI and API, good Vercel/Cloudflare support.
- **Downside:** pinned to 15.5 (stable); Next 16 migration later.
- **Reversible:** yes.

### D-004 · Auth/data abstraction with a local JSON dev store
- **Why:** no Supabase project exists yet (needs founder sign-in) and budget is $0.
- **Benefit:** the app runs and is tested end-to-end with zero external services; switching to Supabase is env-only (`SAMIAM_BACKEND` / `NEXT_PUBLIC_SUPABASE_*`).
- **Downside:** two code paths; the Supabase adapter is type-checked but not yet exercised against a live project.
- **Reversible:** yes.

### D-005 · Session tokens in httpOnly cookies; Supabase anon key only
- **Why:** keep tokens out of client JavaScript; never ship a service-role key to the app.
- **Benefit:** smaller XSS blast radius; RLS is the security boundary.
- **Downside:** Supabase access tokens expire (about 1 hour) and refresh isn't wired yet (see KNOWN_ISSUES).
- **Reversible:** yes; can move to `@supabase/ssr`.

### D-006 · Humility Code enforced in the database, not just the UI
- **Why:** labels and consent rules must survive bugs and future API clients.
- **Benefit:** `is_ai_labeled` cannot be false; real-person likeness and cloned voices require a consent reference; billing tables are read-only to users; creators cannot self-approve listings.
- **Downside:** schema changes needed to relax rules (intended).
- **Reversible:** via migration.

### D-007 · Migration tested with PGlite (Postgres compiled to WASM)
- **Why:** verify the SQL and RLS policies for real without Docker or a hosted DB.
- **Benefit:** fast, free, runs in CI.
- **Downside:** uses a small stub of Supabase's `auth` schema; minor differences from hosted Supabase are possible.
- **Reversible:** yes.

### D-008 · Separate static landing app for GitHub Pages
- **Why:** the main app needs a server (auth, cookies, middleware), which Pages can't run.
- **Benefit:** free public landing now; both apps share the same `@samiam/ui` component, so they stay in sync.
- **Downside:** the static page has no live waitlist form (no backend); it points to the repository instead.
- **Reversible:** yes.

### D-009 · Accounts are 18+ during early access
- **Why:** AI companionship products carry real risks for minors; proper age assurance needs legal review.
- **Benefit:** simpler compliance posture.
- **Downside:** excludes teen users for now.
- **Reversible:** yes, after legal review and age-appropriate safeguards.

### D-010 · Plan prices left unset
- **Why:** pricing is a founder decision.
- **Benefit:** no accidental commitments.
- **Downside:** Phase 5 needs a pricing decision.
- **Reversible:** n/a.

## Phase 2 (character creation wizard)

### D-011 · Preset illustrated avatars generated as SVG, shown as images
- **Why:** budget is $0, and photos or realistic faces risk resembling real people. The brief asked for curated preset avatars with color/style options.
- **Benefit:** 8 styles x 8 palettes x 3 backdrops (192 looks), no image service, no uploads, no real faces, always carries an "AI" badge. Rendering as an `<img>` data URI means SVG can never inject markup.
- **Downside:** abstract, not photoreal. Users who want realistic avatars have to wait for an image-generation provider (behind `AvatarProvider`).
- **Reversible:** yes, add providers; stored as `avatar_provider='preset'` + ref.

### D-012 · Voices are provider-neutral presets; previews use the browser's built-in speech
- **Why:** free, no keys, and swappable. A preset is an id plus pitch/rate/lean; the `VoicePreviewer` interface hides the engine.
- **Benefit:** a future ElevenLabs provider maps the same preset ids to real voices with no schema change (`voice_configs.provider/voice_ref`).
- **Downside:** previews sound different on every device, and a device with no speech engine shows "Preview isn't available". Presets are never cloned voices.
- **Reversible:** yes.

### D-013 · Personality = six sliders + presets; traits are derived, not typed
- **Why:** non-technical users shouldn't write prompts. Sliders are easy and give consistent prompts.
- **Benefit:** the character's system prompt, trait chips and view page all come from the same numbers; presets give a one-tap start.
- **Downside:** less expressive than free text (the background and boundaries fields cover the gap).
- **Reversible:** yes; the sliders are stored as JSON.

### D-014 · Content safety is a layered, conservative, English-only blocklist
- **Why:** a free first line of defense before any real moderation service. Rules cover sexual or romantic content involving anyone under 18, grooming phrases, explicit adult content, self-harm encouragement, weapon/drug instructions, hate, attempts to make a character hide that it's an AI or to jailbreak it, real-person impersonation, and personal data (emails, phones, ID numbers).
- **Benefit:** runs in the browser for instant feedback and again on the server for every save (the server is the real gate). Text is normalized to resist trivial evasion (case, accents, zero-width characters, simple leetspeak, separators).
- **Downside:** it will block some innocent text (for example a kids' tutor who also mentions romance) and will miss clever or non-English abuse. Boundaries and "topics to avoid" use a narrower rule set so people can write protective rules like "never discuss romance with minors".
- **Reversible:** yes; rules are data in `safety.ts`. A hosted moderation API can be added behind the same function.

### D-015 · "Fictional character" confirmation instead of a real-person consent flow
- **Why:** a documented-consent process (verification, storage, revocation) is a legal and product project of its own.
- **Benefit:** Phase 2 stays honest: the wizard requires the creator to confirm the character is fictional, `based_on_real_person` is always false, and the safety check blocks "based on a real person" and impersonation wording. The consent columns remain for a later, reviewed flow.
- **Downside:** can't catch a creator who lies or hides a real name inside an innocent description.
- **Reversible:** yes.

### D-016 · One atomic SQL function (`save_character`) for Supabase saves
- **Why:** a character spans four tables, and the client library can't run a multi-table transaction.
- **Benefit:** all-or-nothing saves; runs as the caller (security invoker), so row-level security still decides who can write; enforces the 20-character limit; tested against real Postgres (PGlite).
- **Downside:** logic lives in SQL as well as TypeScript; changes need a migration.
- **Reversible:** via migration.

### D-017 · Free-tier guard rail: 20 characters per user
- **Why:** bounds storage now and AI/voice cost later.
- **Benefit:** enforced in the local adapter and in the database function, with a friendly message.
- **Downside:** power users hit it; revisit with plans in Phase 5.
- **Reversible:** yes (one constant plus one SQL number).

### D-018 · Characters are private-only in Phase 2
- **Why:** publishing needs moderation review (Phase 6). Every saved character is `visibility='private'` and `status='active'`.
- **Reversible:** yes.

### D-019 · A free stand-in model is the default; real models are chosen by env
- **Why:** $0 budget and no keys. The stand-in is deterministic, follows the same honesty rules, and lets every feature be built and tested end to end.
- **How:** `AI_PROVIDER` wins; otherwise OpenAI if `OPENAI_API_KEY` is set, then Gemini if `GEMINI_API_KEY` is set, otherwise the stand-in. The chat page shows a "Demo mode" banner while the stand-in is active.
- **Reversible:** yes (env only).

### D-020 · Default models: gpt-4.1-mini (OpenAI) and gemini-2.5-flash-lite (Gemini)
- **Why:** cheap, fast models suited to conversation. OpenAI's model page marks gpt-4o-mini as deprecated, so it is not the default. Both are overridable with `OPENAI_MODEL` / `GEMINI_MODEL`.
- **Downside:** quality is below flagship models; revisit after real-user testing.

### D-021 · Streaming over a route handler with newline-delimited JSON
- **Why:** server actions don't stream partial text well. `POST /api/conversations/:id/messages` streams events (accepted, delta, replace, done, memory, notice, blocked, limit, error). It needs a session cookie and rejects cross-origin requests.

### D-022 · Crisis messages are never blocked; under-18 users get an adults-only notice
- **Why:** blocking someone in crisis is harmful. They get a 988 / emergency banner and a careful reply, and nothing from that message is saved as a memory. Self-declared minors are told SamIAm is adults-only.

### D-023 · Output safety replaces the whole reply
- **Why:** partial redaction can leave harmful fragments. Claims to be human and unsafe content trigger a safe replacement message.

### D-024 · Memory design
- **What:** short third-person notes ("The user's name is Robin."), keyed slots for facts that change (name, location, job, favorites), at most 50 per character, never contact details, IDs or ages. Users can view, forget one, or forget all. Identity (the name) is always included in context.
- **Why:** continuity is the core product promise, and privacy is a principle.

### D-025 · Context budget with rolling summaries
- **What:** default 3,000 tokens per reply. When the history no longer fits, older turns are folded into a rolling summary, keeping the newest turns within 60% of the budget so summaries happen in chunks rather than on every message.

### D-026 · Daily message cap
- **What:** the app-wide cap (`SAMIAM_DAILY_MESSAGE_CAP`, default 50) and an optional lower personal cap in Settings; the lower one applies. Replies are counted from usage records since midnight UTC. Blocked messages don't count.

### D-027 · A usage record per AI reply, credits untouched
- **What:** each reply writes a `usage_transactions` row (kind `chat`, tokens, model, estimated `cost_micros`, `credits_delta` 0) through the `record_chat_usage()` security-definer function. Memory and summary calls are recorded as kind `memory`. Credits stay untouched until Phase 5 pricing is approved.

### D-028 · Voice uses browser APIs behind voice-engine interfaces
- **What:** `SpeechInput` (speech-to-text) and `VoicePreviewer` (read-aloud) are implemented with the Web Speech API, so they're free. Buttons are disabled with an explanation where unsupported. ElevenLabs can replace them later without UI changes.

### D-029 · Light-only color scheme and new stepper pills
- **What:** completed wizard steps are now lavender pills with a check mark and dark text, without a color animation. The old pills animated from dark to light and could be caught mid-animation as a dark grey block (reproduced in a test). The page also declares `color-scheme: only light` so a browser's forced dark mode won't recolor the light design.


### D-030 · Supabase project created with auto-grant off; added explicit grants, RLS still enforces row access
- **What:** `database/migrations/0004_api_grants.sql` grants `authenticated` select/insert/update/delete on public tables (and sequence usage), including default privileges for future tables.
- **Why:** the new Supabase project was created with automatic API grants off, so the API roles had no table grants and requests failed with permission errors.
- **Safety:** grants only let the role touch the tables; row-level security (enabled on every table) still decides which rows each user can see or change.

### D-031 · Global monthly AI spend cap of $10, enforced in the app
- **What:** before any real AI provider call (reply, summary or memory extraction), the server totals this calendar month's (UTC) estimated AI cost across all users. If it is at or over `SAMIAM_MONTHLY_AI_BUDGET_USD` (default 10), no provider is called and the user sees: "SamIAm has reached its AI budget for this month, so characters are resting until <first day of next month>." It never falls back to the stand-in, which would pass off canned replies as the AI. If the total can't be read, real AI pauses (fail closed).
- **Why:** the founder approved Gemini's paid tier with a $10/month cap. Google's billing budgets only send alerts; they don't stop charges, so the hard stop lives in SamIAm.
- **How:** cost comes from the `cost_micros` recorded on each `usage_transactions` row; rows without a stored cost are estimated from their token counts and the per-model prices in COSTS.md. The local backend sums its usage file; Supabase uses `public.monthly_ai_spend_usd()` (migration 0005), a SECURITY DEFINER function that returns only the aggregate number, because RLS stops a user reading other users' usage. The free stand-in is not capped (it costs $0).
- **Limits:** the check is not atomic and a turn's cost is recorded after it finishes, so concurrent turns can overshoot by a small amount. Costs are estimates; compare with the vendor dashboard.
- **Approved by:** founder (Dec 12, 2026: Gemini paid tier, $10/month cap).

### D-032 · Read-aloud uses ElevenLabs with the founder's own authorized voice
- **What:** chat read-aloud ("Listen" / "Read replies aloud") and the character-page voice preview call `POST /api/tts`, which requires a signed-in user and speaks the text with ElevenLabs using the founder's own cloned voice "David" (`ELEVENLABS_VOICE_ID`, default `IvBUqsKQhksA0kTIJtVp`), model `eleven_flash_v2_5` (cheapest), MP3. The ElevenLabs key stays on the server. If the route is unconfigured, errors, the daily cap is hit, or the text is over 600 characters, the browser silently falls back to its built-in speech. The "AI character" disclosure stays, and an "AI-generated voice" note sits next to the voice control.
- **Why:** the founder found the browser voice robotic and asked to use his saved ElevenLabs voice "David" (Dec 12, 2026). It is his own voice and he authorized its use.
- **Cost limits:** ElevenLabs uses credits from the founder's existing Creator plan. A per-user daily cap, `SAMIAM_TTS_DAILY_CHARS_PER_USER` (default 3000 characters per UTC day), is enforced on the server through `reserve_tts_chars()` (migration 0006), which checks and records usage atomically. The hard cap is a restricted ElevenLabs API key with a monthly credit limit.
- **Limits:** if migration 0006 hasn't been run, the cap is kept in server memory only (per instance, best effort). Voice buttons stay tied to browser speech support so the fallback always exists. Characters still have no avatar (Phase 4). Usage is reserved before the ElevenLabs call, so a failed call still counts toward the user's daily cap.
- **Requested by:** founder (Dec 12, 2026: "link up to my elevenlabs and use the saved voice David").

### D-033 · Founder welcome video on the landing page, muted autoplay, AI disclosure caption
- **What:** the landing page hero shows the founder welcome video (an AI-generated avatar of David Findley speaking in his authorized "David" voice), served as static files `apps/web/public/welcome.mp4` (3.8 MB, 720×720) and `welcome-poster.jpg`. It autoplays muted, inline, without looping, with `preload="auto"`. A "Tap for sound" button unmutes it and restarts it from the beginning, then the standard controls appear. If the browser refuses even muted autoplay, a "Play with sound" button is shown. Under the video: the caption "AI-generated avatar and voice of founder David Findley, used with his permission." and an expandable "Read transcript". The video sits in the hero's right column on desktop and first on mobile; the example character card moved to the section below. `Landing` takes an optional `heroMedia` slot, so the standalone `apps/landing` page is unchanged.
- **Why:** the founder asked for the welcome video on the homepage, starting as soon as a visitor arrives (Dec 12, 2026). Browsers block autoplay with sound, so it starts muted and sound is one tap away.
- **Downside:** visitors hear nothing until they tap "Tap for sound" (a browser rule, not a choice). Signed-in users are redirected from `/` to the dashboard, so they don't see the video. The 3.8 MB file is downloaded by each landing visitor.
- **Reversible:** yes; remove `heroMedia` from `apps/web/src/app/page.tsx`.
- **Requested by:** founder (Dec 12, 2026).

### D-034 · Welcome video v2 with The Humility Code line and fades; homepage visible when signed in
- **What:** the landing welcome video is replaced by the owner-approved v2 (about 50 s), which adds a line about The Humility Code being written into all of SamIAm's programs as a living constitution, and uses fades. The files have new names, `welcome-v2.mp4` and `welcome-v2-poster.jpg`, so browsers and the CDN don't serve the old cached v1; the old `welcome.mp4` and `welcome-poster.jpg` were removed. The transcript matches the v2 script, and the spoken address "davidmanagement dot github dot io slash humility code" is shown as a real link to https://davidmanagement.github.io/humility-code/. The homepage `/` now renders for everyone: signed-in visitors are no longer redirected to the dashboard, and instead see "Go to your dashboard" in place of the "Create your account" and "Log in" calls to action (header, hero and closing section). Login, sign-up and visiting `/login` or `/signup` while signed in still land on `/dashboard`.
- **Why:** the owner approved v2 (Dec 12, 2026), and signed-in users, including the founder, couldn't see the welcome video on the homepage.
- **Downside:** signed-in users who type the site address now see the homepage instead of going straight to the dashboard; the dashboard is one click away.
- **Reversible:** yes.
- **Approved by:** owner (Dec 12, 2026, v2 approval).

## D-035 — Welcome video falls back to native controls (2026-12-12)
DuckDuckGo desktop blocks even muted autoplay and scripted play(), so the "Play with sound" overlay did nothing. When autoplay is blocked the video now shows the browser's native controls, the overlay no longer covers them, and if a scripted play still fails the overlay is removed so native controls take over.

## D-036 — Real AI replies: OpenAI gpt-6-luna by default, provider chosen by env (2026-12-12)
- **What:** chat stays provider-agnostic (`packages/ai-engine`). `SAMIAM_AI_PROVIDER` (or the older `AI_PROVIDER`) picks `openai`, `gemini` or `standin`; when unset, the first key present wins (OpenAI, then Gemini), otherwise the free stand-in with its "Demo mode" banner. The OpenAI default model is now **gpt-6-luna** (OpenAI's most efficient current model: $0.10 in / $0.50 out per 1M tokens on OpenAI's pricing page, checked Dec 12, 2026), replacing gpt-4.1-mini ($0.40 / $1.60, now listed as deprecated). Gemini stays available (`gemini-2.5-flash-lite`, $0.10 / $0.40). `OPENAI_MODEL` / `GEMINI_MODEL` override the model.
- **Reasoning models:** gpt-5+/gpt-6+/o-series get `reasoning_effort` (default `none`, override `OPENAI_REASONING_EFFORT`) and no custom temperature, because thinking tokens bill as output and add latency. If OpenAI answers 400 (an unsupported parameter), the request is retried once without the optional tuning fields.
- **Unchanged guard rails:** streaming replies, character persona + safety system prompt (`buildChatSystemPrompt`), input safety checks, output safety hook, the global monthly budget (D-031, `SAMIAM_MONTHLY_AI_BUDGET_USD`, default $10, fail closed) and, new in D-037, a per-user monthly allowance by plan.
- **Activation:** add `OPENAI_API_KEY` in Vercel (Production) and redeploy. Nothing else; with no key the stand-in keeps working.
- **Not verified live:** no OpenAI key exists yet, so the gpt-6-luna request shape is verified against mocked HTTP only. First live message after the key is added is the real check (see PAY-TO-LAUNCH step 1).

## D-037 — Plans: Free $0, Plus $9.99/mo, Pro $24.99/mo, enforced on the server (2026-12-12)
- **What:** one config file, `packages/payments/src/plans.ts`, holds prices, features and allowances; the pricing page, Settings, chat limits and read-aloud limits all read it.

| Plan | Price | AI replies / day | Voice read-aloud / day | Per-user AI cost ceiling / month |
| --- | --- | --- | --- | --- |
| Free | $0 | 25 | 300 characters | $0.30 |
| Plus | $9.99 | 150 | 1,500 characters | $2.50 |
| Pro | $24.99 | 500 | 3,000 characters | $6.00 |

- **Enforcement:** the user's plan comes from `public.subscriptions` via `public.current_plan()` (migration 0007). Users can read their own rows but never write them (no insert/update RLS policy); only the Stripe webhook writes, with the service role key. Chat turns use the lowest of: plan replies/day, the optional env ceiling `SAMIAM_DAILY_MESSAGE_CAP` (now unset = no extra ceiling; plans decide), and the user's own Settings limit. Before a real AI call the user's own estimated monthly AI cost (`public.my_monthly_ai_spend_usd()`) is checked against the plan ceiling; reaching it shows "You've used this month's AI allowance on the <plan> plan" and no provider is called. Read-aloud uses min(plan voice chars, `SAMIAM_TTS_DAILY_CHARS_PER_USER`).
- **If migration 0007 isn't run:** everyone is treated as Free (safe default) and the per-user AI ceiling is skipped (the global $10 cap still protects spend).
- **Margin math (estimates, list prices Dec 12, 2026):** gpt-6-luna ≈ $0.00034 per message (1,500 in + 200 out for the reply ≈ $0.00025, plus memory/summary ≈ $0.00009). ElevenLabs Flash API list price $0.04 per 1,000 characters. Stripe 2.9% + $0.30 per charge plus Billing 0.7%.
  - Worst case (every user maxes every allowance every day): Plus costs ≤ $2.50 AI (ceiling) + $1.80 voice (45k chars) + $0.66 Stripe = **$4.96 → ≥ 50% gross margin**. Pro ≤ $6.00 + $3.60 (90k chars) + $1.20 = **$10.80 → ≥ 57%**. A unit test fails if either drops below 50%.
  - Expected case (assume users use ~20% of allowances): Plus ≈ $0.30 AI + $0.36 voice + $0.66 Stripe ≈ $1.32 → **≈ 87%**; Pro ≈ $1.02 + $0.72 + $1.20 ≈ $2.94 → **≈ 88%**. Free user worst case ≈ $0.30 + $0.36 = $0.66/month; expected ≈ $0.10.
  - Caveat: the founder's current ElevenLabs Creator plan ($22/mo, 121,000 credits) costs more per character than the API list price and the restricted key is capped at 30,000 credits/month, so voice for many paying users needs a bigger ElevenLabs plan (see PAY-TO-LAUNCH, "later"). When the key's credits run out, read-aloud silently falls back to the browser voice.
- **Prices are the CoS recommendation, used as the default by the owner's instruction ("take it right to where me paying for something is the last step", Dec 12, 2026). Changing them = edit plans.ts + create matching Stripe prices.**

## D-038 — Payments: Stripe Checkout + Customer Portal + webhook, off until keys exist (2026-12-12)
- **What:** `POST /api/billing/checkout` (form field `plan`) creates a subscription Checkout Session tied to the user (`client_reference_id` and subscription metadata `user_id`); existing subscribers are sent to the Customer Portal instead, so nobody ends up with two subscriptions. `POST /api/billing/portal` opens the Customer Portal (change plan, card, cancel, invoices). `POST /api/stripe/webhook` verifies the `Stripe-Signature` HMAC (5-minute tolerance) and handles `checkout.session.completed` (re-reads the subscription from Stripe), `customer.subscription.created|updated|deleted`; it upserts `public.subscriptions` by Stripe subscription id. Status mapping: active/trialing/past_due keep the plan (past_due = Stripe's retry window), unpaid → past_due, anything else → no paid features.
- **No Stripe SDK:** a ~100-line fetch client and Web Crypto HMAC keep the bundle small and are fully unit-tested with mocks.
- **Off by default:** payments turn on only when `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PLUS`, `STRIPE_PRICE_PRO` are all set and well-formed AND the server can record subscriptions (`SUPABASE_SERVICE_ROLE_KEY`). Until then paid buttons show a disabled "Coming soon", checkout redirects to `/pricing?billing=soon`, and the webhook answers 503 (Stripe retries later). Test keys (`sk_test_`) work the same as live keys.
- **Why:** owner asked to build everything up to the payment step (Dec 12, 2026). No Stripe account was created and nothing was logged into.

## D-039 — The founder's cloned voice only speaks saved AI replies or a fixed preview line (2026-12-12)
- **Problem found:** `POST /api/tts` accepted any text from any signed-in user, so anyone could make the founder's cloned "David" voice say their own words. That breaks the standing rule that users must never be able to voice the clone with their own words.
- **Fix:** the browser no longer sends text. Read-aloud sends `{ conversationId, messageId }`; the server loads that message from the user's own conversation (RLS) and speaks it only if it is an AI reply. Voice previews send `{ preview: true }` and the server speaks a fixed line ("Hi! I'm an AI character on SamIAm, and it's nice to meet you."), never the typed character name. Raw `text` bodies get 400.
- **Echo guard:** a reply that repeats 5+ consecutive words of the user's previous message (or the whole of a short message) is refused (422), so "repeat after me: …" can't be laundered through the AI. Refused requests fall back to the browser's own voice.
- **Residual risk (decision for the owner):** an AI reply can still paraphrase what a user asked for, in the founder's voice. The clean fix is to give characters stock ElevenLabs voices and keep the founder's clone for the founder video only. Flagged in the launch report.

## D-040 — Terms of Service and Privacy Policy pages are drafts, not legal advice; 18+ only (2026-12-12)
- **What:** plain-language `/terms` and `/privacy` with a normal "Last updated December 12, 2026" line, an AI disclosure (characters are AI, can be wrong, not professional advice, not a crisis service, voices are AI-generated and used with permission), content rules (no real people without consent, nothing sexualizing minors), billing/cancellation terms, the list of processors (Vercel, Supabase, OpenAI or Google, ElevenLabs, Stripe), deletion rights, and an **18+ age gate** (the conservative choice; the sign-up checkbox already requires 18+).
- **Internal note:** these are **drafts, not legal advice**, written by the assistant. They need review by the owner and ideally a lawyer before taking real payments. Open points: the operator name defaults to "David Management and Consulting LLC" (`NEXT_PUBLIC_LEGAL_OPERATOR` overrides), governing law / venue clause intentionally omitted, refund wording, and state privacy-law specifics. No on-page "draft" banner, per the owner's instruction.
- **Contact:** `/contact` shows `NEXT_PUBLIC_CONTACT_EMAIL` when set; until then it points to Settings and GitHub issues. A support inbox is an owner decision.

## D-041 — Public pages, SEO basics and site links (2026-12-12)
- **What:** `/pricing`, `/terms`, `/privacy`, `/contact` share a public header (Pricing, Log in / Sign up or Dashboard) and footer (Pricing, Terms, Privacy, Contact, The Humility Code); the homepage gains a Pricing link and the same footer links; the signed-in footer links Plans/Terms/Privacy/Contact; sign-up states that creating an account accepts the Terms and Privacy Policy. Root metadata adds `metadataBase` (`NEXT_PUBLIC_SITE_URL`, default https://samiam-gamma.vercel.app), Open Graph and Twitter cards, canonical URLs, a generated Open Graph image (`/opengraph-image`), `/sitemap.xml` and `/robots.txt` (private app routes and `/api/` disallowed). Settings gains "Plan and billing" (plan, status, replies today, voice allowance, plan cards, Manage billing); the dashboard shows a plan chip; chat limit notices link to the plans.
- **Homepage note** changed from "Free while in beta" to "Free plan, no card needed".

## D-042 — Founding Member Pass: an honest pre-sale section on /pricing, hidden until the owner approves and redemption ships (2026-12-12)
- **Why:** the owner has no funds and wants cash flow ahead of costs. A prepaid pass is the fastest legitimate cash path and needs no upfront cost (Gumroad: 10% + $0.50 per sale, no monthly fee).
- **What:** `apps/web/src/lib/founder.ts` (the numbers and a validator) and `components/founder-pass.tsx`. The card renders on /pricing only when `NEXT_PUBLIC_FOUNDER_PASS_URL` is a plain https URL. It is **unset, so nothing changed for visitors.** Offer: $59 once, 12 months of Plus, 100 seats, no auto-renewal, 30-day refund, refund for everyone if redemption isn't delivered by the listed date. No "lifetime", no countdown, no fake scarcity.
- **Guard:** a unit test fails if the net price per pass (after Gumroad fees) drops below the worst-case cost of 12 months of Plus.
- **Not done on purpose:** no Gumroad listing was created and nothing was published. Redemption (verify a Gumroad license key, bind to one account, expiring Plus entitlement; needs a migration) is not built yet. The pass must not be sold until it is. Listing draft: docs/launch/GUMROAD-FOUNDER-PASS.md.

## D-043 — Optional OpenAI-compatible endpoint (OPENAI_BASE_URL) (2026-12-12)
- **What:** the OpenAI provider accepts `OPENAI_BASE_URL` (https only; credentials in the URL, http and junk are ignored). Lets the app use a free OpenAI-compatible endpoint such as Groq's free tier for the beta instead of prepaying OpenAI $5. Default behavior is unchanged.
- **Privacy:** the endpoint decides who sees user chats, so it is set only by the owner in Vercel. Groq states it doesn't retain inference data by default; whether its free tier permits commercial use is **unverified**, so it is not switched on. Unknown models are costed at the highest listed price in the per-user budget, which is conservative.

## D-044 — Revenue paths, credit programs, hosting and marketing review; stay on Vercel and pay Pro from first revenue (2026-12-12)
- **Research and ranked plan:** docs/launch/REVENUE-PATHS.md. Application drafts (not submitted): docs/launch/APPLICATIONS-DRAFT.md.
- **Hosting:** no migration. Cloudflare free Workers has a 10 ms CPU limit and the Next.js path (vinext) is beta; Netlify Free pauses when credits run out; Oracle needs us to run servers. Vercel Pro ($20/month) is cheaper than the compute to migrate and carries no new outage risk. Rule recommended to the owner: no new fixed cost until money in hand covers about 3 months of it.
- **Marketing copy:** the landing page audiences now name concrete uses (story characters, practice partners) and the creator "AI version of yourself" with documented consent. No claims added that aren't true today.
- **Rejected monetization (Humility Code):** ads inside chats, selling data, paywalled affection or guilt notifications, adult content without real age verification, products for under-18s.
- **Open compliance item (owner's call):** California SB 243 and New York's AI companion law call for a published safety protocol and periodic AI reminders; SamIAm has the crisis banner but no public protocol page or reminder yet.

## D-045 — Password policy: 12+ characters, common/personal passwords blocked, breached passwords refused (2026-12-12)
- **What:** minimum length raised from 8 to 12 (max 128, any characters, spaces allowed). Rules follow NIST SP 800-63B: length over forced symbol mixes, no composition gimmicks. Blocked: a short list of very common passwords, repeated or plain-run patterns (aaaa…, 1234…), and passwords containing the email name or display name. The sign-up, reset and change-password forms show a live strength meter (`packages/shared/src/password.ts`).
- **Breached-password check:** every new password is checked against Have I Been Pwned's Pwned Passwords range API (free, no key). Only the first 5 characters of the SHA-1 hash leave the server (k-anonymity) and padding is requested. It fails OPEN if the service is down or slow (3 s timeout), so an outage can't block sign-ups; set `SAMIAM_HIBP=off` to disable (tests do).
- **Supabase's own leaked-password protection** is a Pro-plan feature (confirmed in Supabase docs, Dec 12, 2026), so we do the check ourselves.
- **Existing accounts:** log-in does not apply the new rules (the 8-character test account still works); rules apply when a password is set or changed.
- **Dashboard step still needed** (defence in depth, the app enforces 12 already): Supabase minimum password length = 12. See `docs/security/SECURITY-SETUP.md`.

## D-046 — Optional two-step login (authenticator app) via Supabase MFA TOTP (2026-12-12)
- **What:** Settings > Security lets a user enrol an authenticator app (QR + setup key), confirm with a first code, and later turn it off (needs password). At login, a correct password leads to `/login/verify` for the 6-digit code. Uses Supabase's free TOTP MFA API; the local dev store has an RFC 6238 implementation so the whole flow is tested end to end.
- **Enforced server-side on every request:** `getUser` rejects a session whose JWT is not `aal2` when the account has a verified factor, so a stolen first-factor session or password alone is useless. Enrolling a factor also invalidates any other first-factor-only sessions.
- **Recovery (honest gap):** Supabase has no backup codes. We tell users to save the setup key (re-adding it to any authenticator restores codes). If both device and key are lost, the owner resets it by hand: Supabase dashboard > Authentication > Users > the user > remove the factor, after verifying identity out of band. Password reset still requires a code when MFA is on, so it can't bypass it.
- **Recommendation (decision for D, not made):** keep it optional for now, add a nudge banner after the first week, and make it mandatory for any account that holds a paid plan or an admin role once payments are live. Mandatory-for-everyone at sign-up would cost conversions for little gain on a chat product.

## D-047 — Brute-force protection and non-revealing errors (2026-12-12)
- **Limits (per window):** log-in 8 per 10 min per email+IP, 30 per 10 min per IP, 30 per hour per email; sign-up 6 per hour per IP; password reset 6 per hour per IP and 3 per hour per email; code guesses 6 per 10 min per login attempt and 30 per 10 min per IP; sensitive settings actions 8 per 10 min per user; chat and voice APIs 40 per minute per user; data export 5 per hour.
- **Two layers:** in-memory counters (always on, best effort on serverless) plus a shared Postgres counter (`rate_limit_hit`, migration 0008) used when `SUPABASE_SERVICE_ROLE_KEY` is set. The shared counter is callable ONLY by the service role so users can't lock each other out by crafting keys. It fails open. Keys are SHA-256 hashes, so no emails or IPs are stored. Supabase Auth also applies its own limits.
- **No account probing:** wrong password and unknown email give the same message; the throttle is per submitted email whether or not the account exists; password-reset always answers "If an account exists…"; sign-up for an already-registered email answers like a new one (check-your-email) on Supabase; unexpected sign-up errors are generic.
- **Tests only:** `SAMIAM_RATE_LIMIT_RELAX` multiplies IP-scoped limits (never per-account ones) so the browser suite's many sign-ups don't trip them.

## D-048 — Sessions, cookies and browser security headers (2026-12-12)
- **Cookies:** httpOnly, SameSite=Lax, Secure, with the `__Host-` prefix in production (host-only, path /, so sibling subdomains can't inject them). Cookie expiry now uses real Set-Cookie expiry (a plain delete is ignored for `__Host-` cookies).
- **Timeouts:** idle sign-out after 12 h without activity, absolute sign-out 14 days after login (was 30 days with no idle limit), enforced in middleware for pages and APIs (`SAMIAM_IDLE_TIMEOUT_MINUTES`, `SAMIAM_SESSION_MAX_DAYS` override). Honest limit: the timers live in cookies, so they protect unattended devices, not a stolen cookie (httpOnly, rotation and sign-out-everywhere cover that).
- **Token refresh (new):** the access token (about 1 h) is now refreshed in middleware from the refresh token. Before this, sessions silently died when the access token expired.
- **Re-authentication:** changing the password, turning off two-step login and deleting the account all require the current password again, rate limited. Billing: checkout and the portal are not password-gated (Stripe authenticates the card holder; the session is the only gate); flagged as a gap, not a promise.
- **Sign-out:** normal sign-out now ends only this session (it previously ended all of them via the admin call). "Sign out of all devices" and password change (others) use Supabase scoped logout.
- **Headers:** per-request nonce CSP from middleware (`script-src 'self' 'nonce-…' 'strict-dynamic'`, no unsafe-inline/eval in production; `style-src` still allows inline styles; `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action` limited to self + Stripe, `media-src 'self' blob: data:` for the welcome video and read-aloud audio, `upgrade-insecure-requests`), HSTS 2 years (no preload), X-Frame-Options DENY, nosniff, Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy (camera, microphone, geolocation, payment, usb off), COOP same-origin, no-store on API and auth routes. Cost: every page now renders per request (nonces need it); acceptable at this scale.
- **Mic note:** Permissions-Policy turns the microphone off. If a talk-to-yourself mode is built later, change it to `microphone=(self)`.

## D-049 — Privacy: RLS audit, self-serve export and deletion, minimal logging (migration 0008) (2026-12-12)
- **Audit result:** every public table has RLS on. Two real findings fixed in 0008: (1) `creator_profiles` was readable by everyone including `payout_account_ref`; now only the owner, admins, or when the creator has a published character can read it. (2) The logged-out role (`anon`) had default table grants; revoked (the app never reads tables as anon). `database/scripts/rls_audit.sql` re-runs the audit on the live database; `tests/db/security.test.ts` checks RLS on every table, cross-user isolation, anon lock-out, the rate-limit function and account deletion on every CI run.
- **Export:** `GET /api/account/export` downloads the account, characters, conversations, messages, memories and plan as JSON, through the same RLS-protected reads as the app. No password hashes or tokens.
- **Delete:** Settings > Delete my account (password + typing DELETE; refused while a paid subscription is active so billing isn't orphaned). Uses `delete_my_account()` (migration 0008; cascades through every foreign key). Without 0008 it falls back to the service role key, else asks the user to contact support.
- **Logging:** the server writes no `console` output at all, so no chat content, passwords or tokens reach Vercel logs (verified by search, Dec 12, 2026). Rate-limit keys are hashes.
- **Migration 0008 is optional for the app to run** (everything degrades gracefully) but needed for shared rate limits, self-serve deletion and the two privacy fixes.

## D-050 — Public /security page and "bank-level" wording (2026-12-12)
- **What:** `/security` lists what is in place and, separately, what is not: no independent audit or pentest, no SOC 2 / ISO 27001 (hosting providers have them, we don't), no hardware keys or passkeys, no automatic backup codes, no 24/7 monitoring, chats are not end-to-end encrypted. `/.well-known/security.txt` published.
- **Why:** the owner asked for bank-level protection and privacy. We match banks on several controls (strong passwords, breach check, 2FA, lockouts, session limits, headers, data isolation) but are not a regulated bank and must not claim it (Humility Code: refuse deception). Nowhere in the app or marketing should it say "bank-grade", "certified" or "SOC 2".

## D-051 — Founding Member Pass redemption (migration 0009) (2026-12-12)
- **What:** Settings > Founding Member Pass verifies a Gumroad license key (`/v2/licenses/verify`, product id from `GUMROAD_FOUNDER_PRODUCT_ID`, `increment_uses_count=false`), binds it to one account, and grants Plus for 12 calendar months. The card on /pricing stays hidden until `NEXT_PUBLIC_FOUNDER_PASS_URL` is set, and the Settings form stays hidden until the product id and `SUPABASE_SERVICE_ROLE_KEY` are set.
- **Data:** `pass_redemptions` (service role only, RLS on, no policies; key hash is the primary key so one key can only ever belong to one account). The raw key is stored server-side only, so refunds can be re-checked; it is never shown to browsers. Redemption is one atomic SQL function. Expiry is enforced in `current_plan()` and `effectivePlanId`, so it needs no cron job.
- **Fail rules:** Gumroad outage never revokes or blocks an existing pass; refund/chargeback/dispute (not won) revokes; a buyer with an active paid plan is asked to redeem later instead of silently wasting the pass.
- **Not done on purpose:** the Gumroad product is not created, nothing is published, no one is contacted.

## D-052 — AI-companion law compliance: reminders and /safety (2026-12-12)
- **Laws checked:** New York General Business Law Article 47 (§1701-1702): a companion must notify users it is not human at the start of an interaction and at least every three hours of continuing interaction, and must have a protocol for suicidal ideation/self-harm (refer to crisis services); Attorney General enforces, up to $15,000 a day. California SB 243 (Business & Professions Code §22601-22605, effective Jan 1, 2026): clear notice that the companion is AI, a crisis-prevention protocol published on the operator's site, a reminder at least every three hours for users the operator knows are minors, a statement that companions may not be suitable for some minors, and annual reports to the Office of Suicide Prevention from July 1, 2027 (private right of action for injury).
- **Built:** an in-chat banner "you're talking with an AI character, not a human" shown when a chat opens and again every 170 minutes (a deliberate margin under 3 hours; also when a tab returns to focus or a message is sent after the interval), for every user, not just minors. A line under the composer says AI companions may not be suitable for some minors and SamIAm is 18+. A public /safety page documents the protocol (988 for the US, what the crisis banner does, minors, how we try to prevent harm) and its honest limits (self-declared age only, no ID check; filters can miss things; not a crisis service). Footer links added; /safety and /security are in the sitemap.
- **Honest gaps (not claimed anywhere):** we do not verify age; we are not certain SamIAm legally counts as a "companion chatbot"; no annual report is filed because nothing is due until 2027.
- **For D:** (1) decide whether to commit to the 2027 report (we would need to count crisis-referral notifications, which the app does not log today, by design for privacy). (2) A lawyer should confirm scope; the page is not legal advice.

## D-053 — Groq free tier verdict (2026-12-12)
- Read the Groq Services Agreement, Your Data page and Terms of Use on Dec 12, 2026. Details and quotes are in docs/launch/REVENUE-PATHS.md §4. **Short version:** no training on our data (supported by the contract text), commercial use of the free API tier is allowed in practice but not stated in so many words, so keep the live app on OpenAI and use Groq only for the beta if D accepts the residual doubt. Nothing was signed up for.

## D-054 — Env vars and migrations added (2026-12-12)
- Migration `database/migrations/0009_founder_pass.sql` (idempotent). New server-only env `GUMROAD_FOUNDER_PRODUCT_ID`. Nothing is required for the app to run without them: the Settings form simply doesn't appear.

## D-055 — SamIAm installable as a web app (PWA), privacy-limited service worker (2026-12-12)
- **What:** D asked for an app; a native app isn't available on the current plan and the stores cost money, so SamIAm is now a progressive web app (PWA): people add it to their home screen and it opens full-screen with its own icon. $0.
- **Manifest:** `apps/web/src/app/manifest.ts` serves `/manifest.webmanifest` (name and short name SamIAm, standalone, start_url and scope `/`, theme and background `#f6f3ee` paper). Icons 192, 512, maskable 512 and Apple touch 180 in `apps/web/public/icons/`, drawn from the wordmark (Fraunces, ink `#16141a`, italic accent `I` `#5b3df5`) on paper. The old favicon is still the default triangle; not changed here.
- **iOS:** apple-touch-icon link plus Apple web app meta tags (title SamIAm, default status bar).
- **Service worker (`/sw.js`):** caches only public static files (`/_next/static/`, `/icons/`, favicon, `/offline.html`). Pages are always fetched from the network and never stored; if the network fails, a navigation gets the static offline page. API, auth, RSC/data requests, media and other origins are never touched. New versions install, take over and delete old `samiam-` caches; `/sw.js` is served `no-cache`.
- **Headers:** unchanged. The CSP already allows `worker-src 'self'` and `manifest-src 'self'`; registration is done by the app's own nonced script. HSTS and Permissions-Policy untouched.
- **Install hint:** small dismissible card. Chrome/Android: appears on `beforeinstallprompt` with an Install button. iOS Safari: "tap Share, then Add to Home Screen". Hidden when already installed; "Not now" is remembered in that browser's localStorage (a flag only).

## D-056 — Support email is Hoss906@proton.me (2026-12-12)
- **Decision (D):** support address Hoss906@proton.me. It is now the default in `apps/web/src/lib/site.ts`, so /contact, /terms, /privacy, /security and /safety show it without any Vercel setting (`NEXT_PUBLIC_CONTACT_EMAIL` still overrides it). Added to the Gumroad receipt text in docs/launch/GUMROAD-FOUNDER-PASS.md. The footer links to the Contact page and has no separate support link, so it is unchanged.

## D-057 — Founding Member Pass redemption opens by January 31, 2027 (2026-12-12)
- **Decision (D):** redemption opens by January 31, 2027; if it isn't open by then, every buyer gets a full refund. Stated in docs/launch/GUMROAD-FOUNDER-PASS.md and on the /pricing Founding Member Pass card (`FOUNDER_PASS.redemptionBy`; the card stays hidden until the listing URL is set). The listing is still not created or published.

## D-058 — Migration 0010: anon loses EXECUTE on three internal functions (2026-12-12)
- `database/migrations/0010_revoke_anon_execute.sql` revokes EXECUTE on `handle_new_user()`, `set_updated_at()` and `is_admin()` from PUBLIC and anon (PUBLIC is how anon still had it after 0008). `is_admin()` is granted back to authenticated because RLS policies call it as the signed-in user. Triggers keep working: Postgres checks EXECUTE on a trigger function when the trigger is created, not when it fires (verified in tests). Idempotent. **Not run on Supabase**; apply by hand, then use the verification query in the file.

## D-059 — Anonymous daily counts of crisis referrals (migration 0011) (2026-12-12)
- **Decision (D):** keep anonymous aggregate counts for California SB 243 reporting. When a user's message triggers the crisis notice, the server calls `record_safety_event('crisis_referral')` with the user's own session, without waiting and ignoring errors, so chat is never slowed or broken.
- **Data:** `safety_daily_counts(day, kind, count)` only. No user id, conversation, message, IP or time finer than the UTC day. RLS on; only admins (`is_admin()`) can read through the API, plus the service role; nobody writes the table directly. Signed-in users may only call the counting function; anon can't. A signed-in user could inflate the count by calling it directly; acceptable for an aggregate.
- /safety says we keep these anonymous counts for legally required reporting. **Not run on Supabase.** Until 0011 is applied, counting is silently skipped.
- Honest limit: the count is of crisis notices shown by our automatic detection, which can miss or over-trigger.

## D-060 — Public /investors page from the v2 investor deck (2026-12-12)
- **What:** new public page `/investors` (CHC-30), linked from the footer (home page and public pages) and listed in the sitemap. It gives a short, honest overview: the product, The Humility Code values, the business model including the planned creator marketplace (70% creator / 30% SamIAm, authorized likeness and voice only) and business licensing as upside, and the Base and Creator-led scenario projections. Marked "Prepared with AI assistance." $0; no new services.
- **Figures (v2 model, checked against the Summary and Odds sheets):** Base $1.3K MRR Dec 2027, $289K ARR Dec 2030, break-even 2029; Creator-led $5.7K MRR Dec 2027, $1.71M ARR Dec 2030, break-even 2028. Odds of $1M ARR by 2030: 1–3% subscriptions only, 2–5% creator-led. The creator-led projection itself: 15–30%, labeled the plan we would carry out, not the most likely outcome. The $100M goal: well under 1%, labeled a goal, not a forecast. Status stated plainly: pre-revenue and in beta, no paying customers, $0 revenue. Sources point to the deck's cited sources.
- **Securities caution:** a prominent box says the page is not an offer to sell or a solicitation of an offer to buy securities, plus a prominent forward-looking-statements disclaimer. The page names no amounts raised, valuation, equity terms, ask or funding need. An e2e test fails if such wording appears or if a deck file is linked.
- **Request the deck:** no suitable Supabase table or insert path exists, and adding a public anonymous write path would need a new migration applied to production plus spam protection, so it was not added. The form (name, email, firm, message) opens the visitor's own email app with a message to Hoss906@proton.me, which they review and send; a plain mailto link is the fallback without JavaScript. Nothing is stored on the site. The site's CSP (`form-action`) does not allow mailto form posts, so the form uses a client-side handler instead of widening the CSP. The deck is not hosted or attached publicly; requests are answered by hand.
- **For D:** decide whether deck requests by email are acceptable, or whether he wants stored form submissions later (needs a migration and spam protection). The page should get a lawyer's look before it is shared widely with investors.

## D-061 — /creators waitlist and application page (migration 0012) (2026-12-12)
- **Decision (D, Dec 12, 2026):** build the /creators waitlist and application page from the spec in SamIAm-100M-Path.md §10. Creator split: 80% to founding (early) creators, then 70% later, stated as planned terms subject to the final creator agreement. Brand deals: no political content. The program is planned, not live: waitlist and application only.
- **Page:** `/creators` explains the consent-first program under The Humility Code: the creator controls their AI and can pause or end it; users can never script a creator clone's words; AI is always labeled; only authorized likeness and voice; no adult content; 18+ only. FAQ covers fans, revoking consent, launch timing and brand deals (per-campaign creator approval, AI disclosure, no political content). Marked "Prepared with AI assistance." No file uploads; no likeness, voice, photos or payment details collected.
- **Forms:** creator application (name, email, main platform, handle, approximate audience size, content category, why join; required boxes: 18+, owns or is authorized to license the likeness and voice, agrees to be contacted). Separate brand interest form at `/creators#brands` (company, contact name, email, use case). Both are Next.js server actions.
- **Storage (migration `0012_creator_waitlist.sql`):** tables `creator_applications` (status new / contacted / loi / declined) and `brand_interest` (status new / contacted / declined). RLS on: anon and authenticated may INSERT only; only admins (`public.is_admin()`) may SELECT; no UPDATE/DELETE through the API. Check constraints require the consent boxes, a plausible email and length caps. The server inserts with the public anon key (`Prefer: return=minimal`), so no service key is needed. Local/test backend appends to a JSON-lines file instead.
- **Spam protection ($0):** hidden honeypot field (filled = silently dropped, shown as success), server-side per-IP limit of 5 submissions per form per hour (shared counter when configured), length checks on server and in the database, and required consent boxes.
- **Site wiring:** footer link "Creators", sitemap entry, link from /investors, privacy policy line covering waitlist and brand-interest data with a deletion contact (Hoss906@proton.me, also on /creators).
- **Not built (spec extras left out):** admin list UI, CSV export, email notification per application, country field, per-platform follower counts. Admins review rows in the Supabase dashboard or SQL editor.
- **Migration status:** see the executor report; apply 0012 in the Supabase SQL editor if it is not yet applied. Until then the forms show a "couldn't save" message.

## D-062 — Founder's personal name removed from public SamIAm copy; credited as "Sam" (2026-12-16)
- **What:** the owner approved removing his personal name from all public-facing SamIAm content and using his pen name "Sam". The welcome video caption, its `aria-label`, and the first transcript line on the homepage now credit "Sam"; the AI disclosure ("AI-generated avatar and voice…", "This video uses an AI version of my face and voice, made with my permission.") is unchanged. The matching e2e assertions were updated. Draft public copy in `docs/launch/VIDEO-SCRIPTS.md` and `docs/launch/PRODUCT-HUNT.md` now says "Sam".
- **Left as is (owner decision needed):** the Terms and Privacy pages name the operator "David Management and Consulting LLC" (default in `apps/web/src/lib/site.ts`, overridable with `NEXT_PUBLIC_LEGAL_OPERATOR`). That is the registered legal entity; replacing it changes who the legal terms name, so it was not changed here.
- **Known limit:** the welcome video itself (`welcome-v2.mp4` and its poster) shows the founder's face and the audio introduces him by his personal name. Text edits cannot change that; removing it needs a new video or removing the video, which is an owner decision.
- **Not changed:** GitHub account handles and URLs containing "davidmanagement" (github.com/davidmanagement/…, davidmanagement.github.io/…), which are account identifiers needed for working links; internal decision log, deployment notes, cost notes, application drafts and code/test fixtures.

## D-063 — Founder welcome video taken off the live site (2026-12-16)
- **What:** the homepage no longer renders the founder welcome video. The `heroMedia={<WelcomeVideo />}` prop and its import were removed from `apps/web/src/app/page.tsx`, so the hero shows the example character card again, as it did before D-033. With the video gone, its caption, "Tap for sound" button and transcript are gone too.
- **Why:** the video shows the founder's face and its audio introduces him by his personal name, which conflicts with his Dec 16 rule of no face or voice in videos and his approval to remove his personal name from public SamIAm content. After D-062 the caption credited "Sam" while the audio still said his personal name, which was not honest.
- **Not served, not deleted:** `welcome-v2.mp4` and `welcome-v2-poster.jpg` were moved with `git mv` from `apps/web/public/` to `apps/web/media-retired/`, which Next.js does not serve, so `/welcome-v2.mp4` and `/welcome-v2-poster.jpg` return 404. The component `apps/web/src/components/welcome-video.tsx` is kept unchanged but unused.
- **Reversible:** move the two files back into `apps/web/public/` and restore the import and `heroMedia` prop in `apps/web/src/app/page.tsx`.
- **Tests:** the two homepage e2e tests in `tests/e2e/auth.spec.ts` now assert that no video or transcript is shown and that the video and poster URLs return 404.
- **Unchanged:** the Terms and Privacy operator line ("David Management and Consulting LLC"), which names the registered legal entity.
