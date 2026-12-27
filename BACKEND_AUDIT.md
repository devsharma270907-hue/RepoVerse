# RepoVerse Backend Audit — Phase 0

**Scope:** Complete inspection of `RepoVerse/backend/src`, `tests`, models, routes, middleware, services, utilities, and documentation (`REPOVERSE_PRD.md`, `API.md`).

---

## 1. Architecture Inventory

### Directory & Module Summary
- **Entry & App:** `src/server.ts`, `src/app.ts`
- **Config:** `env.ts` (Zod fail-fast validation), `db.ts` (MongoDB / in-memory server), `passport.ts`, `sentry.ts` (secret-scrubbing `beforeSend`)
- **Middleware:** `requireAuth.ts`, `validate.ts`, `aiBudget.ts`, `rateLimiters.ts`, `noSqlSanitize.ts`, `errorHandler.ts`
- **Jobs & Realtime:** `jobs/staleAnalyses.ts` (`setInterval` sweep), `socket/index.ts` (JWT-authenticated Socket.io with server-assigned `user:<id>` rooms)
- **Domain Modules (9):** `auth`, `users`, `github`, `repos`, `analyses`, `graph`, `insights`, `ai`, `workspace`
- **Services:**
  - `services/analyzer/`: `fetcher.ts`, `parser.ts`, `graphBuilder.ts`, `health.ts`, `ignore.ts`, `pipeline.ts`, `queue.ts`, `timeout.ts`, `graph.types.ts`
  - `services/ai/`: `client.ts` (Anthropic SDK wrapper), `embeddings.ts` (Voyage/OpenAI over `fetch`, Atlas `$vectorSearch` + cosine fallback)
  - `services/github/`: `tokenValidator.ts`
- **Models (10):** `User`, `LoginAttempt`, `Repo`, `Analysis`, `GraphNode`, `GraphEdge`, `FileSnapshot`, `FileEmbedding`, `Explanation`, `AiUsage`, `SavedView`, `PinnedFinding`
- **Utilities:** `appError.ts`, `encryption.ts` (AES-256-GCM), `githubUrl.ts`, `jwt.ts`, `logger.ts`, `ownershipCheck.ts`, `redactSecrets.ts`, `tokenCompare.ts`

### Mounted API Surface
- Root: `GET /health`, `GET /ready`
- `/api/v1/auth`: `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /google`, `GET /google/callback`
- `/api/v1/users`: `GET /me`, `GET /me/export`, `GET /me/sessions`, `DELETE /me/sessions`, `DELETE /me/sessions/:sessionId`, `PUT /me/github-token`, `DELETE /me/github-token`, `DELETE /me`
- `/api/v1/github`: `GET /repos`
- `/api/v1/repos`: `POST /`, `GET /`, `GET /:id`, `POST /:id/refresh`, `GET /:id/analyses`, `GET /:id/views`, `POST /:id/views`, `DELETE /:id`
- `/api/v1/analyses`: `GET /:id`, `GET /:id/pins`, `POST /:id/pins`, `GET /:id/report`
- `/api/v1/graph`: `GET /:id`, `GET /:id/tree`, `GET /:id/node`, `GET /:id/callers`
- `/api/v1/insights`: `GET /:id/cycles`, `GET /:id/health`, `GET /:id/impact`
- `/api/v1/ai`: `POST /analyses/:id/explain`, `POST /analyses/:id/search`
- `/api/v1/workspace`: `GET /views/:id`, `PATCH /views/:id`, `DELETE /views/:id`, `PATCH /pins/:id`, `DELETE /pins/:id`

---

## 2. Strengths Verified in Code
1. **Strict ownership isolation:** `assertOwnership()` consistently scopes queries by `userId` and returns `404` instead of `403`.
2. **Solid Express 5 compatibility:** Custom in-place `noSqlSanitize` and `validate` handle Express 5's getter-only `req.query` cleanly.
3. **Strong auth fundamentals:** SHA-256 pre-hash before bcrypt for refresh tokens (avoids 72-byte truncation), rotation with reuse-detection revocation, account lockout for unknown emails, dummy bcrypt timing equalizer, HMAC-signed CSRF state for Google OAuth.
4. **Sound diff-aware call edge recomputation:** `parseSourceDir` merges reused `FileSnapshot` entries with newly parsed files and runs `applyCallEdges(parsedFiles)` over the full merged set.
5. **Credential fallback ladder:** `fetcher.ts` safely falls back from user PAT → server `GITHUB_TOKEN` → anonymous read for public repos without compromising private-repo protection.
6. **Secret redaction & prompt-injection hardening:** `redactSecretsDetailed` scrubs 8 secret patterns before LLM calls, and prompts explicitly label repo data as untrusted.

---

## 3. Actual Implementation Gaps (Docs vs. Code)

| # | Area | Documented Claim | Actual Code Behavior | Severity |
| :-: | :--- | :--- | :--- | :---: |
| 1 | **Source persistence** | "Source code from analyzed repositories is **never** persisted" (`API.md`, `README.md`) | `Explanation.source.text` persists the redacted source excerpt (up to `AI_EXPLAIN_MAX_SOURCE_CHARS`, default 16KB) in MongoDB inside `explanation.model.ts` for cache hits. | Medium |
| 2 | **Cycle severity weighting** | "Severity score weighted by the **fan-in** of involved files" (`REPOVERSE_PRD.md` §4.4) | `detectCycles()` in `graphBuilder.ts` computes `maxFan` using `file.imports.length` (**fan-out**, not fan-in), despite naming the variable `fanIns`. | Medium |
| 3 | **Cycle path ordering & hints** | "Full path (`A → B → C → A`) ... Suggested resolution hints (break point)" (`PRD` §4.4) | `detectCycles()` returns Tarjan pop order (`const path = [...scc]`) with no rotation to follow edges and no break-point heuristic. | Medium |
| 4 | **Root `repo:<id>` node** | Listed in `API.md` node key table | `buildGraph()` never creates a `repo:<id>` node. | Low |
| 5 | **Job scheduling** | PRD lists `node-cron` | `node-cron` is not in `package.json`; `jobs/staleAnalyses.ts` uses `setInterval`. | Low |
| 6 | **Stale comment in Smart Search** | `ai.controller.ts` states Atlas Vector Search is a future upgrade | `embeddings.ts` already implements Atlas `$vectorSearch` + cosine fallback. | Low |
| 7 | **Linting** | Not documented explicitly as missing | No ESLint/Prettier config or `lint` script exists in `backend/package.json`. | Low |

---

## 4. Performance, Reliability & Security Weaknesses

### Performance
1. **`ai.controller.ts` (`explainNode`) overfetches all edges:** Loads every `GraphEdge` for the entire analysis (`GraphEdge.find({ analysisId })`) and filters in JS instead of using the existing `{ analysisId, from }` and `{ analysisId, to }` compound indexes with `$or`.
2. **`embeddings.ts` (`cosineVectorSearch`) loads up to 2,000 full vectors into RAM** on every semantic query when Atlas `$vectorSearch` is unavailable.
3. **`embeddings.ts` (`EMBEDDINGS_MAX_FILES = 500`):** Caps indexing at the first 500 files in walk order rather than prioritizing high-fan-in / entrypoint / core source files.
4. **`graph.controller.ts` (`getGraphCallers`)** and **`insights.controller.ts` (`getImpact`)** load all edges of an analysis per request with no in-memory/Redis adjacency caching.
5. **`health.ts` (`repoHealthScore`)** computes an unweighted average — tiny boilerplate files affect the score equally with core 500-line services.

### Reliability
1. **Permanent `atlasUnavailable` latch (`embeddings.ts`):** A single transient `$vectorSearch` failure permanently flips `atlasUnavailable = true` for the lifetime of the Node process, disabling Atlas Vector Search until restart.
2. **No transaction/cleanup on mid-pipeline write failure (`pipeline.ts`):** If `FileSnapshot.insertMany` or finalization fails after `GraphNode.insertMany` / `GraphEdge.insertMany`, orphaned graph rows remain attached to the failed `analysisId`.
3. **Stale sweep uses `createdAt` instead of `startedAt` (`staleAnalyses.ts`):** A job waiting legitimately in the queue can be falsely marked `ANALYSIS_TIMEOUT` if queue wait + execution time exceeds `ANALYSIS_TIMEOUT_SECONDS + 30s`.
4. **In-memory queue (`queue.ts`):** Not durable across restarts and prevents horizontal scaling; `MAX_GLOBAL_CONCURRENCY = 2` is hardcoded.
5. **Snapshot & embedding retention blocks history:** `pipeline.ts` deletes all `FileSnapshot` and `FileEmbedding` records except the latest + predecessor analysis.
6. **Health findings are not persisted per analysis:** `GET /insights/:id/health` recomputes scores on every call by loading the entire graph, and there is no historical debt snapshot collection.

### Security
1. **Revoked session access tokens stay valid until expiry (up to 15m):** `requireAuth.ts` verifies the JWT signature and checks user existence in MongoDB, but does not verify whether `payload.sid` is still present/active in `user.refreshTokens`.
2. **Global `10kb` JSON body limit (`app.ts`):** Good default, but future multi-turn AI chat (`Ask Your Codebase`) will need a route-scoped body limit so legitimate conversation histories aren't rejected.
3. **No route-level `rateLimit` on `/users/me/github-token`:** A user could repeatedly trigger external GitHub API validation calls via `PUT /users/me/github-token`.
4. **`errorHandler.ts` in non-prod** leaks raw `err.message` (acceptable in dev, ensure `NODE_ENV=production` in deployed envs).
5. **Class `extends` resolution is name-only (`graphBuilder.ts`):** Unrelated classes sharing a simple name produce false inheritance edges.

---

## 5. Readiness Assessment for Future Capabilities

| Future Feature | Existing Modules Reused | Gaps / Dependencies to Add |
| :--- | :--- | :--- |
| **1. Architectural X-Ray** | `graphLoader`, `GraphNode`, `GraphEdge`, `getGraphTree`, `detectCycles`, `health.ts` | Needs folder/module clustering (layer detection), architectural boundary rules, entry-point classification, and persisted architecture summary schema. |
| **2. Change Impact Simulator** | `insights.controller.ts` (`getImpact`), `GraphEdge`, `GraphNode`, `FileSnapshot` | Current impact collapses symbols to files and only simulates a single existing node. Needs **multi-node/multi-file** simulation, symbol-level BFS, weighted blast radius (using complexity + fan-in + cycle membership), and optional "what-if" edge/file diff overlay. |
| **3. Conversational Ask Your Codebase** | `ai/client.ts`, `ai/embeddings.ts`, `aiBudget`, `aiRateLimit`, `redactSecrets`, `fetcher.ts` | Smart Search is stateless single-turn. Needs `Conversation` / `Message` models, citation grounding (file + line ranges), context-window budgeting, route-scoped body limit, and streaming (SSE or Socket.io). |
| **4. Technical Debt Radar** | `health.ts`, `Analysis.summary`, `Analysis.cycles`, `GraphNode` complexity/LOC metrics | Needs persisted `HealthSnapshot` / debt items per analysis, debt severity & estimated effort scoring, hotspot ranking (complexity × coupling × cycle participation), and trend deltas across analyses. |
| **5. Repository Evolution & Commit Comparison** | `Analysis` (`commitSha`, `finishedAt`, `summary`), `FileSnapshot`, `repos.service.ts` | `FileSnapshot` is currently pruned to latest + predecessor, preventing multi-commit diffs. Needs persistent **lightweight commit metric snapshots** (`EvolutionSnapshot`), explicit diff API (`GET /analyses/:baseId/diff/:headId`), and node/edge/metric delta calculation. |

### Key Cross-Feature Dependencies
```text
Core Graph & Metrics Layer (hardening existing modules)
   ├──► Technical Debt Radar (persisted health/debt snapshots + hotspot math)
   ├──► Repository Evolution & Commit Comparison (lightweight retained snapshots + diff engine)
   │        └──► feeds trendlines into Technical Debt Radar
   ├──► Architectural X-Ray (module clustering + layer/boundary inference)
   │        └──► enriches context for Change Impact Simulator & Ask Your Codebase
   ├──► Change Impact Simulator (symbol + multi-node blast radius + weighted risk)
   └──► Conversational Ask Your Codebase (threads + hybrid retrieval + tool-grounded context from X-Ray, Impact & Debt)
```
