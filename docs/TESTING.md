# Testing

| Layer | Tool | Location | What it proves |
| --- | --- | --- | --- |
| Unit | Vitest | `tests/unit` | Engines (memory recall/forget, voice consent, revenue split); avatar presets (all 192 combinations render safe, AI-badged SVG); voice presets and the browser previewer (pitch/rate, voice choice, unavailable case); wizard validation (catalog ids, sliders, limits, untrusted input); content safety (19 blocked cases, 6 allowed cases, boundary rules, every free-text field); system-prompt honesty rules; backend selection; local auth; character create/list/get/update/delete with per-user isolation and the 20-character limit |
| Database | Vitest + PGlite | `tests/db` | Migrations 0001 and 0002 apply on Postgres; `save_character()` creates and updates a full character atomically and round-trips through the adapter mapping; other users can't read, update or delete it; auth required; limit enforced; value constraints; deletes cascade;  new-user trigger; RLS isolation between users; AI-label and consent constraints; users can't edit credit balances; creators can't self-approve listings |
| End-to-end | Playwright (desktop + Pixel 7) | `tests/e2e` | Wizard: every step with validation errors, avatar/palette/backdrop changes, voice preview (stubbed speech engine) with the preset's pitch, presets and slider tweaks, topics to avoid, fictional confirmation, create, view, edit, delete (with cancel), dashboard list/view/edit/delete, unsafe text blocked, owner-only access, no horizontal overflow on mobile; plus: landing renders; protected routes redirect; register → sign out → wrong password error → log in → dashboard; settings update; duplicate email rejected |

Run everything with `npm run verify`. CI runs the same steps on every push.
