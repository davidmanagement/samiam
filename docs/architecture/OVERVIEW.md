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

## Chat flow (Phase 3)

1. The chat page posts to `/api/conversations/:id/messages` and reads a stream of NDJSON events.
2. `runChatTurn` (apps/web/src/lib/server/chat.ts): input safety (`checkUserMessage`) → daily cap → save the user message → rank memories → assemble context within the token budget (older turns folded into a rolling summary) → stream from the env-selected `ChatModelProvider` through the output-safety hook → save the reply → record usage → extract and save memories.
3. Providers (packages/ai-engine): `StandInChatProvider` (free, default), `OpenAIChatProvider`, `GeminiChatProvider`; `createChatProviderFromEnv` picks one.
4. Memory (packages/memory-engine): heuristic or model-backed extraction, `rankMemories`, `assembleContext`, summarizers.
5. Voice (packages/voice-engine): `SpeechInput` for dictation and `VoicePreviewer` for read-aloud, both browser-based today.
6. Storage: `DataAdapter` conversation, message, memory and usage methods in the local and Supabase adapters; migration 0003 adds summaries, memory keys, the personal cap and `record_chat_usage()`.
