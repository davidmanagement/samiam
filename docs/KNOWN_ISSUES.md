# Known Issues

| # | Issue | Impact | Plan |
| --- | --- | --- | --- |
| K-1 | Supabase adapter is not yet tested against a live Supabase project (none exists yet). | Unknown bugs may appear when switching backends. | After the founder creates the free project, run the e2e suite with `SAMIAM_BACKEND=supabase`. |
| K-2 | Supabase access tokens expire after about 1 hour and are not refreshed yet. | Users would be sent to log in again hourly in Supabase mode. | Phase 2: move to `@supabase/ssr` with middleware refresh. |
| K-3 | Local dev store is a single JSON file, one process, no email verification, no password reset. | Not suitable for production. On Vercel it lives in /tmp and is wiped. | Use Supabase for any real users. |
| K-4 | No password reset or email change flow yet. | Users who forget a password are stuck (local mode). | Supabase provides reset emails; UI in Phase 2. |
| K-5 | No account deletion or data export UI yet. | Privacy promise is partly unfulfilled until built. | Add before private beta (Phase 3). |
| K-6 | Age gate is self-declared (checkbox). | Not real age assurance. | Legal review before launch; stronger checks if required. |
| K-7 | No rate limiting on sign-up/log-in. | Brute-force risk once public. | Supabase has built-in auth rate limits; add app-level limits before beta. |
| K-8 | Static landing has no waitlist form. | Can't capture leads from the Pages site yet. | Add a free form backend or Supabase table once the project exists. |
| K-9 | Vercel's free Hobby plan is for non-commercial use only. | Once SamIAm charges money, it must move to a paid plan or a host whose free tier allows commercial use. | Decide before Phase 5 (payments). |
| K-10 | Fonts load from Google Fonts at build time. | Builds need internet access. | Acceptable; can self-host fonts later. |
| K-11 | The Supabase adapter's character save/load code (RPC call, nested select) is verified only against the SQL function and mapping in PGlite, not through Supabase's HTTP layer. | A PostgREST quirk could surface on first real use. | Run the full e2e suite once with `SAMIAM_BACKEND=supabase` after the founder creates the project. |
| K-12 | Content safety is a basic English-only pattern list. | Misses clever, obfuscated or non-English abuse and blocks some innocent text (for example children's content that also mentions romance). | Add a hosted moderation check and human review before the marketplace (Phase 6). Report false positives to tune rules. |
| K-13 | The fictional-character confirmation is self-declared. | A creator could lie; there is no way to verify likeness. | A documented-consent flow is needed before any real-person or cloned-voice feature. |
| K-14 | Voice previews depend on the device's built-in speech engine. | They sound different per device, and some browsers have no voices (the button is disabled with an explanation). | ElevenLabs sample previews in Phase 4 behind the same `VoicePreviewer` interface. |
| K-15 | The wizard does not save drafts. Reloading mid-way loses the progress. | Annoying on long stories. | Add draft autosave in Phase 3. |
| K-16 | Avatars are abstract illustrations only (no customizable faces/outfits). | Less personal than users may expect. | Image-generation avatar provider in a later phase, with likeness checks. |
| K-17 | Deleting a character is permanent and takes its memories and conversations with it (a confirmation step is shown). | No undo. | Soft-delete/trash in a later phase. |
| K-18 | Accessibility is built in (labels, focus management, keyboard-operable radios, reduced layout shift) but has not had a formal audit or screen-reader pass. | Possible gaps. | Run an audit before public launch. |
