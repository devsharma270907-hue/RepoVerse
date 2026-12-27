# RepoVerse Backend Improvement Roadmap

This roadmap sequences hardening before new feature development so Phases 1–5 build cleanly on reliable, well-indexed foundations without rewriting existing working endpoints.

---

## Recommended Implementation Order

### Phase 1 — Hardening, Correctness & Query Performance (Prerequisite)
**Goal:** Fix verified audit bugs, close reliability gaps, and prepare clean internal service boundaries.

1. **Fix `detectCycles()` in `src/services/analyzer/graphBuilder.ts`:**
   - Compute severity from actual **fan-in** (incoming edges) instead of `imports.length` (fan-out).
   - Rotate SCC paths into real directed cycle order (`A → B → C → A`) and emit a deterministic `breakPoint` edge suggestion.
2. **Optimize `explainNode` edge query (`src/modules/ai/ai.controller.ts`):**
   - Replace full-collection scan with indexed `$or` query on `{ analysisId, from }` / `{ analysisId, to }`.
3. **Replace permanent `atlasUnavailable` latch (`src/services/ai/embeddings.ts`):**
   - Use a TTL backoff (e.g., retry `$vectorSearch` after 5 minutes) instead of permanently disabling it.
4. **Fix stale-analysis sweep (`src/jobs/staleAnalyses.ts`):**
   - Evaluate `startedAt` for running jobs and use a separate longer timeout for `queued` jobs.
5. **Cleanup partial writes on failed analyses (`src/services/analyzer/pipeline.ts`):**
   - In `fail()` / error catch, delete partial `GraphNode`, `GraphEdge`, and `FileSnapshot` records written for that failed `analysisId`.
6. **Add linting & standardize docs:**
   - Add ESLint + TypeScript lint script to `package.json`.
   - Update `API.md` / `README.md` to accurately note `Explanation.source.text` redacted excerpt caching and remove the stale comment in `smartSearch`.
   - Optional: add a lightweight rate limiter on `PUT /users/me/github-token`.
7. **Extract reusable graph service (`src/services/graph/graphService.ts`):**
   - Consolidate adjacency-map building and traversal currently duplicated across `graph.controller.ts`, `insights.controller.ts`, and `ai.controller.ts`.

---

### Phase 2 — Repository Evolution & Technical Debt Radar
**Goal:** Unlock historical tracking and rich debt telemetry before building higher-level AI reasoning on top of them.

1. **Data model additions:**
   - `AnalysisMetricsSnapshot` (lightweight, **never pruned**): `repoId`, `analysisId`, `commitSha`, `repoScore`, `weightedScore`, `fileCount`, `symbolCount`, `cycleCount`, `debtScore`, `totalLoc`, `avgComplexity`, `hotspots[]`, `createdAt`.
   - `DebtItem` (or embedded summary per analysis): categorized debt findings (`CODE_COMPLEXITY`, `COUPLING`, `CYCLE`, `DEAD_CODE`, `OVERSIZED`) with severity, file path, symbol, line, and heuristic effort score.
2. **New endpoints:**
   - `GET /api/v1/repos/:id/evolution` — time-series of metrics across completed analyses.
   - `GET /api/v1/analyses/:baseId/compare/:headId` — structural diff (added/removed/changed files, symbols, cycles, health/debt deltas).
   - `GET /api/v1/insights/:id/debt` — Technical Debt Radar (ranked hotspots = complexity × coupling × cycle participation, effort estimate, category breakdown).
3. **Enhancement to `health.ts`:**
   - Add optional LOC-weighted `repoScore` alongside the existing unweighted `repoScore` (preserve backward compatibility).

---

### Phase 3 — Architectural X-Ray
**Goal:** Move from raw file/symbol graphs to architectural layers, boundaries, and module dependencies.

1. **Analyzer module (`src/services/analyzer/architecture.ts`):**
   - Group files into logical modules/layers by folder convention + import direction (e.g., `routes/controllers`, `services`, `models/data`, `middleware`, `utils`, `tests`).
   - Compute module-to-module dependency matrix, coupling/instability, and boundary violations (e.g., data layer importing controllers).
   - Classify entrypoints, hubs (high fan-in), and sinks/leaves (high fan-out or zero dependents).
2. **New endpoint:**
   - `GET /api/v1/insights/:id/architecture` — Architectural X-Ray summary (layers, module graph, hub/entrypoint roles, boundary violations).

---

### Phase 4 — Change Impact Simulator
**Goal:** Upgrade single-file BFS impact into a multi-file, symbol-aware blast radius simulator.

1. **New simulation engine (`src/services/analyzer/impactSimulator.ts`):**
   - Accept multiple target node keys (`files` and/or `symbols`).
   - Perform symbol-level + file-level BFS across `calls`, `imports`, and `extends`.
   - Calculate weighted blast radius score (direct vs transitive dependents, fan-in, cyclomatic complexity, cycle involvement, layer criticality).
2. **New endpoint:**
   - `POST /api/v1/insights/:id/simulate-impact` — `{ targets: string[], direction?: 'dependents'|'dependencies', includeSymbols?: boolean }`.

---

### Phase 5 — Conversational Ask Your Codebase
**Goal:** Evolve single-turn Smart Search into grounded, multi-turn architectural Q&A.

1. **Data models:**
   - `Conversation` (`userId`, `repoId`, `analysisId`, `title`, `isDeleted`, timestamps).
   - `ConversationMessage` (`conversationId`, `role: 'user'|'assistant'`, `content`, `citations[]`, `modelVersion`, `tokenUsage`).
2. **Retrieval & grounding upgrade:**
   - Combine hybrid search (keyword + vector embeddings) with compact context from **Architectural X-Ray**, **Technical Debt Radar**, and **Impact Analysis**.
   - On-demand secret-redacted source excerpts via `fetcher.ts` for top cited files/symbols.
   - Route-scoped larger JSON body limit (e.g., `64kb`) without loosening the global `10kb` limit.
   - Maintain strict `aiRateLimit`, `aiBudget`, and prompt-injection defenses.
3. **New endpoints:**
   - `POST /api/v1/ai/analyses/:id/conversations`
   - `GET /api/v1/ai/analyses/:id/conversations`
   - `GET /api/v1/ai/conversations/:conversationId`
   - `POST /api/v1/ai/conversations/:conversationId/messages`
   - `DELETE /api/v1/ai/conversations/:conversationId`

---

## Architectural Changes Required Before Scaling
1. **Queue durability:** Keep the `enqueueAnalysis()` interface unchanged; swap the in-memory array in `queue.ts` for BullMQ + Redis when running >1 backend instance.
2. **Embedding prioritization:** Prioritize entrypoints and high-fan-in files before applying `EMBEDDINGS_MAX_FILES` so large repos index their most important modules first.
3. **Session revocation precision (optional hardening):** Check `payload.sid` against active session IDs if immediate logout/revocation invalidation is required (use a short Redis/in-memory cache to avoid extra DB overhead).
