# RepoVerse Final Backend Architecture (Phases 0–7)

**Stack:** Node.js (`>=22`), Express `5.3.0`, TypeScript `7.0.2` (`strict: true`, `noUncheckedIndexedAccess: true`), MongoDB + Mongoose `9.12.1`, Socket.io `4.8.4`, Anthropic Claude SDK (`@anthropic-ai/sdk`), `ts-morph`, `simple-git`, Zod `4.6.7`, Winston, Sentry.

---

## 1. Module Architecture

```text
RepoVerse/backend/src/
├── server.ts                  # Sentry → DB → Socket.io → stale sweep → listen + graceful shutdown
├── app.ts                     # Request ID, metrics, /health, /ready, /metrics, Helmet, CORS, sanitize, rate limits, routes, errorHandler
├── config/                    # env.ts (Zod), db.ts, passport.ts, sentry.ts
├── middleware/                # requestId, noSqlSanitize, requireAuth (with live sid check), validate, aiBudget, rateLimiters, errorHandler
├── jobs/                      # staleAnalyses.ts (timeout sweep + orphan clone reaper)
├── socket/                    # index.ts (JWT-guarded user:<id> rooms)
├── services/
│   ├── analyzer/
│   │   ├── fetcher.ts         # GitHub API meta, discovery, raw reads, commits, shallow clone (credential fallback ladder)
│   │   ├── ignore.ts          # Ignore dirs/lockfiles + TS/Python/fallback extension maps
│   │   ├── parser.ts          # ts-morph + Python regex + fallback + diff-aware sha256 reuse
│   │   ├── graphBuilder.ts    # Nodes/edges, fan-in/out, Tarjan SCC cycles with fan-in severity & breakPoint
│   │   ├── health.ts          # Code Health Score (0–100) + located findings
│   │   ├── architecture.ts    # Phase 2: Architectural X-Ray (14 layers, roles, patterns, findings, modularityScore)
│   │   ├── impactSimulator.ts # Phase 3: Static change-impact estimator (confirmed vs inferred, explainable risk)
│   │   ├── technicalDebt.ts   # Phase 5: Technical Debt Radar (stable fingerprints, 8 categories, compare)
│   │   ├── evolution.ts       # Phase 6: Version comparison & architectural evolution diff
│   │   ├── pipeline.ts        # Hardened lifecycle (queued → fetching → parsing → building_graph → done/failed/cancelled)
│   │   ├── queue.ts           # In-process concurrency queue with per-user & per-analysis cancellation
│   │   └── timeout.ts         # Wall-clock pipeline timeout
│   ├── ai/
│   │   ├── client.ts          # Anthropic SDK structured JSON wrapper + Zod validation
│   │   ├── embeddings.ts      # Voyage/OpenAI embeddings, Atlas $vectorSearch with 5m TTL cosine fallback
│   │   └── codebaseRag.ts     # Phase 4: Hybrid RAG (keyword + symbol + vector + graph + X-Ray + flow hints)
│   └── github/
│       └── tokenValidator.ts  # PAT verification against GitHub API
└── modules/
    ├── auth/                  # Register, login, refresh rotation, logout, lockout, Google OAuth
    ├── users/                 # Profile, active sessions, AES-256-GCM PAT, GDPR export & cascade delete
    ├── github/                # Public repo search/discovery
    ├── repos/                 # Register, list, refresh, soft delete, views
    ├── analyses/              # Polling, cancel, pins, report export
    ├── graph/                 # Graph levels, tree, node inspector, reverse callers
    ├── architecture/          # Phase 2: ArchitectureSnapshot + X-Ray controller
    ├── insights/              # Cycles, health, impact BFS, Impact Simulator, Technical Debt Radar
    ├── ai/                    # Explain, Smart Search, Ask Your Codebase conversations
    ├── evolution/             # Phase 6: Commits, commit impact, history, version compare, exports
    └── workspace/             # Saved views, pinned findings
```

---

## 2. Database Collections (16 Mongoose Models)
1. `User` (refresh sessions + encrypted `githubToken` `select: false`)
2. `LoginAttempt` (TTL-indexed brute-force lockout)
3. `Repo` (unique `{ userId, githubOwner, githubName, branch }`)
4. `Analysis` (partial unique index `uniq_active_analysis_per_repo`, `'cancelled'`, `failureCategory`, `attempts`)
5. `GraphNode` (unique `{ analysisId, key }`)
6. `GraphEdge` (indexed `{ analysisId, from }`, `{ analysisId, to }`)
7. `FileSnapshot` (latest + predecessor retention for diff-aware refresh)
8. `FileEmbedding` (latest + predecessor retention + Atlas Vector index)
9. `Explanation` (cached AI explanations keyed `{ analysisId, nodeKey }`; includes redacted excerpt `source.text`)
10. `AiUsage` (`kind: 'explain' | 'search' | 'chat'`, indexed `{ userId, createdAt }`)
11. `SavedView`
12. `PinnedFinding`
13. `ArchitectureSnapshot` (Phase 2 — unique `{ analysisId }`)
14. `ImpactReport` (Phase 3 — persisted simulations)
15. `Conversation` (Phase 4 — repository-scoped chat threads)
16. `ConversationMessage` (Phase 4 — grounded messages with citations & execution flow)
17. `DebtSnapshot` (Phase 5 — unique `{ analysisId }`, retained for historical debt comparisons)

All user-owned derived collections are cleaned up on analysis cancellation/failure (transient artifacts) and **hard-deleted** on `DELETE /api/v1/users/me` (verified end-to-end in `tests/e2e.workflow.test.ts`).
