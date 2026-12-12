# Internal API (Phase 1)

Phase 1 has no public HTTP API. The app uses Next.js server actions:

| Action | File | Input (form fields) | Result |
| --- | --- | --- | --- |
| `signUpAction` | apps/web/src/app/actions/auth.ts | displayName, email, password, ageConfirmed, termsAccepted | Redirect to /dashboard, or an error/confirm-email message |
| `signInAction` | same | email, password | Redirect to /dashboard, or an error |
| `signOutAction` | same | none | Clears cookies, redirect to /login |
| `updateProfileAction` | apps/web/src/app/actions/settings.ts | displayName | "Saved." or an error |

| `saveCharacterAction` | apps/web/src/app/actions/characters.ts | id (or null) and the wizard's character JSON | Redirect to /characters/<id>, or an error with per-step issues |
| `deleteCharacterAction` | same | id | Redirect to /dashboard?deleted=1 |

| `startConversationAction` | apps/web/src/app/actions/chat.ts | characterId | Redirect to /chat/<id> |
| `deleteConversationAction` | same | id | Redirect to /chat?deleted=1 |
| `deleteMemoryAction` / `clearMemoriesAction` | same | id + characterId / characterId | Refreshes the memories page |
| `updateMessageCapAction` | same | dailyMessageCap (empty = default) | "Saved." or an error |

## Chat streaming endpoint (Phase 3)

`POST /api/conversations/<id>/messages` with JSON `{ "content": "..." }`. Requires the session cookie; same-origin only. Responds with `application/x-ndjson`, one event per line:

| Event | Fields | Meaning |
| --- | --- | --- |
| `accepted` | message, used, cap | The user message passed safety and the cap, and was saved |
| `notice` | kind (`crisis` or `minor`), message | Show support resources or the adults-only notice |
| `delta` | text | Next piece of the reply |
| `replace` | text | Replace the reply so far (output safety or empty reply) |
| `done` | message | The saved assistant message |
| `memory` | items | New things the character will remember |
| `blocked` | message | Input refused; nothing saved or counted |
| `limit` | message, used, cap | Daily cap reached |
| `error` | message | Something failed; the user's message may have been saved |

Status codes: 401 not signed in, 403 cross-origin, 404 bad id, 400 bad JSON.

All character input is normalized and validated (catalogs, limits, content safety, fictional confirmation) by `@samiam/character-engine` before it reaches a data adapter.

Adapter interfaces: apps/web/src/lib/server/backend/types.ts. A versioned REST/JSON API for mobile clients and enterprise integrations is planned for Phase 7.
