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
