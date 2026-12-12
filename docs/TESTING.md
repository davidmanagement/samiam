# Testing

| Layer | Tool | Location | What it proves |
| --- | --- | --- | --- |
| Unit | Vitest | `tests/unit` | Engines (character validation, honesty-first prompts, memory recall/forget, voice consent, avatar escaping, revenue split), backend selection, local auth (hashing, sessions, sign-out) |
| Database | Vitest + PGlite | `tests/db` | Migration applies on Postgres; new-user trigger; RLS isolation between users; AI-label and consent constraints; users can't edit credit balances; creators can't self-approve listings |
| End-to-end | Playwright (desktop + Pixel 7) | `tests/e2e` | Landing renders; protected routes redirect; register → sign out → wrong password error → log in → dashboard; settings update; duplicate email rejected |

Run everything with `npm run verify`. CI runs the same steps on every push.
