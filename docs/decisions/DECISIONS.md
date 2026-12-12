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
