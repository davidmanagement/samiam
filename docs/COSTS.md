# API and Infrastructure Cost Report

**Current monthly cost: $0.00** (as of Dec 12, 2026). No paid services, no API keys in use.

| Service | Tier | Used for | Free-tier limits worth knowing | Status |
| --- | --- | --- | --- | --- |
| GitHub (public repo) | Free | Code, issues | n/a | In use |
| GitHub Actions | Free for public repos | CI (lint, types, tests, build, e2e) | Free minutes for public repos | In use |
| GitHub Pages | Free | Static landing page | 1 GB site, soft 100 GB/month bandwidth | In use |
| Supabase | Free | Postgres, Auth | 500 MB DB, 50k monthly active users, project pauses after 1 week without activity, 2 free projects | Not created yet |
| Vercel | Hobby (free) | Hosting the web app | Non-commercial use only (see KNOWN_ISSUES K-9) | Not created yet |
| PGlite, Playwright, Vitest | Open source | Tests | n/a | In use |

## Costs that will start in later phases (not committed)

- **LLM calls** (Phase 3): per token. Start on a free tier and meter every message (`usage_transactions.cost_micros`).
- **Voice/TTS** (Phase 4): per character. The founder's existing ElevenLabs plan may cover early testing.
- **Video avatars** (Phase 7): per minute; typically the most expensive part.
- **Payments** (Phase 5): per-transaction fees only.

Any spend requires founder approval with a hard cap.
