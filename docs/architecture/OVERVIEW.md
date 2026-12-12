# Architecture Overview

~~~
Browser ──► Next.js (apps/web)
              ├─ Server Components / Server Actions (auth, dashboard, settings)
              ├─ lib/server/backend  ── AuthAdapter + DataAdapter
              │      ├─ local    (JSON file, dev only)
              │      └─ supabase (Supabase Auth + Postgres, RLS, anon key)
              └─ packages/*  (provider interfaces; vendors chosen by config)
                     ai-engine · character-engine · memory-engine
                     voice-engine · avatar-engine · payments · shared · ui
~~~

- **Security boundary:** Postgres row-level security. The web app only ever uses the public anon key plus the user's access token.
- **Sessions:** httpOnly, SameSite=Lax cookies (Secure in production). Middleware is a fast gate; every protected page re-validates the session on the server.
- **Provider pattern:** each engine exports an interface and a free development implementation. Real vendors (LLM, TTS, avatar, payments) are added as new providers without touching core logic.
- **Character wizard:** the browser collects a `CharacterInput` (client-side checks for instant feedback); a server action re-normalizes and re-validates it (catalogs, limits, content safety, fictional confirmation) before any adapter sees it. Supabase saves go through the atomic `save_character()` SQL function, which runs under row-level security.
- **Honesty rules** live in three places: the character-engine system prompt (rules first, not overridable), DB constraints, and the UI (AI badges).
