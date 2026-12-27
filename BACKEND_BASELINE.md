# RepoVerse Backend Baseline — Phase 0

**Audit Date:** 2026-12-28  
**Target Directory:** `RepoVerse/backend`  
**Runtime / Tooling:** Node.js (`>=22`), Express `^5.3.0`, Mongoose `^9.12.1`, TypeScript `^7.0.2` (`strict: true`, `noUncheckedIndexedAccess: true`), Vitest `^5.1.0`

---

## 1. Executive Baseline Comparison

| Metric | Previous Documented Baseline | Actual Verified Baseline | Status |
| :--- | :--- | :--- | :--- |
| **Vitest Test Suites** | 19 suites | **21 suites** (`cors.test.ts`, `githubFallback.test.ts` added) | Pass (21/21) |
| **Total Tests** | 126 passing | **135 passing** | Pass (135/135) |
| **Test Failures** | 0 | **0** | Clean |
| **TypeScript Typecheck (`npm run typecheck`)** | — | Exit code `0` (`tsc --noEmit`) | Pass |
| **Production Build (`npm run build`)** | — | Exit code `0` (`tsc -p tsconfig.json`) | Pass |
| **Linting (`npm run lint`)** | — | **Not configured** (no ESLint/Prettier scripts or configs in `backend/package.json`) | Missing |
| **Rate-Limiter IPv6 Validation Warning** | Present (`ERR_ERL_KEY_GEN_IPV6`) | **Resolved** (uses `ipKeyGenerator` in `src/middleware/rateLimiters.ts`) | Clean |

---

## 2. Actual Test Suite Results

Command: `cd RepoVerse/backend; npm test`  
Result: **21 passed (21) | 135 passed (135) | Duration: 126.02s** (import 62%, tests 36%, transform 1%)

| Test File | Tests | Result |
| :--- | :---: | :---: |
| `tests/ai.test.ts` | 11 | Pass |
| `tests/analyzer.test.ts` | 15 | Pass |
| `tests/auth.test.ts` | 10 | Pass |
| `tests/cors.test.ts` | 3 | Pass |
| `tests/cron.test.ts` | 2 | Pass |
| `tests/embeddings.test.ts` | 8 | Pass |
| `tests/githubDiscovery.test.ts` | 6 | Pass |
| `tests/githubFallback.test.ts` | 6 | Pass |
| `tests/githubPat.test.ts` | 8 | Pass |
| `tests/health.test.ts` | 2 | Pass |
| `tests/incremental.test.ts` | 4 | Pass |
| `tests/languages.test.ts` | 5 | Pass |
| `tests/limits.test.ts` | 1 | Pass |
| `tests/oauth.test.ts` | 5 | Pass |
| `tests/redact.test.ts` | 6 | Pass |
| `tests/repos.test.ts` | 21 | Pass |
| `tests/sentry.test.ts` | 2 | Pass |
| `tests/sessions.test.ts` | 6 | Pass |
| `tests/socket.test.ts` | 4 | Pass |
| `tests/users.test.ts` | 4 | Pass |
| `tests/workspace.test.ts` | 6 | Pass |
| **Total** | **135** | **100% Pass** |

---

## 3. Environment Configuration Status (`.env` / `.env.memory`)

No secret values are recorded here — only configuration readiness:

| Variable / Feature | `.env` | `.env.memory` | Runtime Impact |
| :--- | :--- | :--- | :--- |
| `MONGODB_URI` | Configured | N/A (`USE_MEMORY_DB=true`) | Ready |
| `ANTHROPIC_API_KEY` | **Not set / placeholder** | Not set | `POST /ai/analyses/:id/explain` returns `503 AI_NOT_CONFIGURED`; Smart Search degrades to keyword-only |
| `EMBEDDINGS_PROVIDER` | Unset (defaults to `'none'`) | Unset | Semantic vector indexing skipped; Smart Search keyword-only |
| `GITHUB_TOKEN` | **Not set / placeholder** | Not set | Unauthenticated GitHub API capped at 60 req/hr |
| `GOOGLE_CLIENT_ID` / `SECRET` | **Not set / placeholder** | Not set | Google OAuth routes return `404 NOT_FOUND` |
| `SENTRY_DSN` | Unset | Unset | Error monitoring disabled (no-op) |

---

## 4. Known Non-Failing Issues / Operational Warnings Observed

1. **No Git repository initialized:** `RepoVerse/` is not currently under `git` version control (`fatal: not a git repository`).
2. **No linter/formatter configured:** `package.json` lacks `lint`, `format`, or ESLint/Prettier config.
3. **Atlas `$vectorSearch` unavailable in in-memory tests:** Expected warning during `tests/embeddings.test.ts`; falls back cleanly to in-process cosine similarity.
4. **In-memory job queue:** `src/services/analyzer/queue.ts` keeps queued jobs only in RAM.
5. **No `node-cron` dependency:** Documentation references `node-cron`, but `src/jobs/staleAnalyses.ts` uses `setInterval`.
