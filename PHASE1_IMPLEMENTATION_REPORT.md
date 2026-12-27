# RepoVerse Phase 1 — Core Backend Hardening Report

**Date:** 2026-12-28  
**Scope:** Core reliability, lifecycle hardening, security tightening, query performance, observability, and targeted Phase 0 bug fixes. No existing endpoints were deleted or rewritten.

---

## 1. Summary of Changes

### A. Analysis Lifecycle & Cancellation
- **Files:** `src/modules/analyses/analysis.model.ts`, `analyses.service.ts`, `analyses.controller.ts`, `analyses.routes.ts`, `src/services/analyzer/queue.ts`, `pipeline.ts`, `src/jobs/staleAnalyses.ts`, `src/modules/repos/repos.controller.ts`
- Added `'cancelled'` terminal status: `queued → fetching → parsing → building_graph → done | failed | cancelled`.
- Added `TERMINAL_STATUSES`, `attempts`, `failureCategory` (`user_error | github | timeout | resource_limit | internal | cancelled`), and `cancelledAt` fields on `Analysis`.
- Added **partial unique MongoDB index** `uniq_active_analysis_per_repo` preventing duplicate active analyses per repo even under concurrent requests (`11000` mapped cleanly to `409 ANALYSIS_IN_PROGRESS`).
- Added `POST /api/v1/analyses/:id/cancel` (ownership-guarded, returns `409 ANALYSIS_NOT_ACTIVE` on terminal jobs).
- Added safe non-terminal transition guards in `pipeline.ts` (`step()`, `fail()`, and final `done` update all filter `status: { $nin: TERMINAL_STATUSES }`).
- Added `cleanupPartialArtifacts()` to remove partial `GraphNode`, `GraphEdge`, `FileSnapshot`, and `FileEmbedding` records on failure, cancellation, or stale timeout.
- Protected newer results from being pruned by older finishing runs by keeping the two latest `done` analyses sorted by `finishedAt: -1`.
- Fixed `staleAnalyses.ts` to evaluate `startedAt` for running jobs and use a separate 2× timeout window for `queued` jobs; marks `failureCategory: 'timeout'` and cleans partial artifacts.

### B. Security Hardening
- **Immediate session revocation (`src/middleware/requireAuth.ts`):** When an access token contains `sid`, `requireAuth` now verifies the session still has an active (unused, unexpired) refresh entry. Logging out or revoking a session invalidates the access token immediately rather than waiting up to 15 minutes.
- **Prototype-pollution key filtering (`src/middleware/noSqlSanitize.ts`):** Added `__proto__`, `constructor`, and `prototype` to the stripped key set.
- **GitHub PAT endpoint rate limit (`src/middleware/rateLimiters.ts`, `src/modules/users/user.routes.ts`):** Added `githubTokenRateLimit` (10 req/min/user) on `PUT /api/v1/users/me/github-token` to protect outbound GitHub token validation calls.

### C. Observability & Error Handling
- **Request IDs (`src/middleware/requestId.ts`, `src/types/express.d.ts`):** Echoes safe incoming `X-Request-Id` headers or generates a UUID per request; attached to `req.requestId` and included in 5xx error logs and JSON error bodies.
- **Structured 5xx logging (`src/middleware/errorHandler.ts`):** Logs `requestId`, `method`, `path`, `error`, and `stack` without request bodies, credentials, or source code.
- **Operational metrics (`src/utils/metrics.ts`, `src/app.ts`):** Exposed `GET /metrics` reporting uptime, HTTP status counts, analysis lifecycle counters (`queued`, `done`, `failed`, `cancelled`, `retried`), and heap/RSS memory.

### D. Phase 0 Audit Fixes (Performance & Accuracy)
- **Cycle detection (`src/services/analyzer/graphBuilder.ts`):** Fixed `detectCycles()` to weight severity using actual **fan-in** (incoming imports) instead of fan-out, reverse Tarjan pop order to follow import direction, and emit a deterministic `breakPoint: { from, to }` suggestion edge.
- **Indexed edge lookup (`src/modules/ai/ai.controller.ts`):** Replaced full `GraphEdge.find({ analysisId })` scan in `explainNode()` with an indexed `$or` query on `{ from, to }`.
- **Atlas Vector Search backoff (`src/services/ai/embeddings.ts`):** Replaced the permanent `atlasUnavailable` boolean latch with a 5-minute TTL backoff (`atlasRetryAfter`).
- **Stale documentation fixed (`docs/API.md`, `ai.controller.ts`):** Documented `POST /analyses/:id/cancel`, `GET /metrics`, `X-Request-Id`, `failureCategory`, and clarified `Explanation.source.text` redacted excerpt caching.

---

## 2. Verification & New Tests
- Added `tests/hardening.test.ts` (8 new tests) covering:
  - `X-Request-Id` generation, echoing, and header-injection rejection
  - `GET /metrics` structure
  - Immediate access-token revocation on logout
  - `POST /api/v1/analyses/:id/cancel` (ownership isolation, partial artifact cleanup, double-cancel 409)
  - DB-level duplicate active analysis prevention (`11000`)
  - `sweepStaleAnalyses` artifact cleanup and `failureCategory: 'timeout'`
  - `detectCycles` fan-in weighting and `breakPoint` suggestion
  - `classifyFailure` category mapping
- TypeScript strict check (`npm run typecheck`): **Passed (0 errors)**
- Production build (`npm run build`): **Passed**
- Full test suite: **22/22 suites, 143/143 tests passing** (21 existing suites / 135 tests passed + new `tests/hardening.test.ts` 8/8 passed)
