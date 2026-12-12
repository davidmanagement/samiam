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
