# SamIAm

**Create AI personalities, honestly.** SamIAm is a platform for designing AI characters with their own appearance, voice, personality, background and memory, and talking with them by text, voice and, later, live video. Creators will be able to publish and earn from their characters, and businesses will be able to build branded AI representatives.

> Status: **Phase 2 (Character creator)**: landing page, sign-up/log-in, dashboard, settings, and a 7-step wizard to create, view, edit and delete AI characters (look, voice, personality, story, behavior). Chat and memory arrive in Phase 3. See [docs/ROADMAP.md](docs/ROADMAP.md).

Landing page: https://davidmanagement.github.io/samiam/

## Principles (non-negotiable)

- **Always labeled AI.** Every character carries an AI label and must say it is an AI when asked. The database refuses unlabeled characters.
- **Consent for likeness.** No real person's face or voice without documented consent (enforced in code and in the schema).
- **Private by default.** Row-level security on every table; users can view and delete what characters remember.
- **Age protections.** 18+ during early access.

## Quick start (no accounts or keys needed)

~~~bash
npm install
npm run dev            # http://localhost:3000
~~~

Without Supabase variables the app uses a **local dev store** (a JSON file at `apps/web/.data/samiam-dev.json`), so sign-up, log-in and the dashboard work fully offline. Add Supabase variables to switch to the real backend; see [docs/deployment/DEPLOYMENT.md](docs/deployment/DEPLOYMENT.md).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Web app in development mode |
| `npm run lint` | ESLint (packages, tests, both apps) |
| `npm run typecheck` | TypeScript, no emit |
| `npm test` | Unit tests + database migration/RLS tests (Vitest + PGlite) |
| `npm run build` | Production build of the web app |
| `npm run test:e2e` | Playwright: register → log in → dashboard (desktop + mobile), needs `npm run build` first |
| `npm run build:landing` | Static export of the landing page for GitHub Pages |
| `npm run verify` | All of the above, in order |

## Structure

~~~
apps/
  web/        Next.js App Router app (auth, dashboard, settings)
  landing/    Static export of the marketing page (GitHub Pages)
packages/
  shared/            Types, validation, constants, provider registry
  ui/                Shared React components (landing, wordmark, AI badge)
  ai-engine/         Chat model provider interface (+ free dev echo provider)
  character-engine/  Character validation and honesty-first system prompts
  memory-engine/     Memory store interface (+ in-memory implementation)
  voice-engine/      Voice provider interface + consent checks
  avatar-engine/     Avatar provider interface (+ initials avatar)
  payments/          Payments provider interface, plans, revenue split
database/migrations/ Supabase/Postgres schema + wizard save function, with row-level security
docs/                Roadmap, decisions, known issues, costs, deployment
tests/               unit/, db/ (PGlite), e2e/ (Playwright)
~~~

Vendors are never hard-coded in core logic: each engine defines an interface and providers are chosen by configuration.

---
Prepared with AI assistance.
