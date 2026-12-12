# Internal API (Phase 1)

Phase 1 has no public HTTP API. The app uses Next.js server actions:

| Action | File | Input (form fields) | Result |
| --- | --- | --- | --- |
| `signUpAction` | apps/web/src/app/actions/auth.ts | displayName, email, password, ageConfirmed, termsAccepted | Redirect to /dashboard, or an error/confirm-email message |
| `signInAction` | same | email, password | Redirect to /dashboard, or an error |
| `signOutAction` | same | none | Clears cookies, redirect to /login |
| `updateProfileAction` | apps/web/src/app/actions/settings.ts | displayName | "Saved." or an error |

Adapter interfaces: apps/web/src/lib/server/backend/types.ts. A versioned REST/JSON API for mobile clients and enterprise integrations is planned for Phase 7.
