# Repository Evolution Intelligence — Technical Documentation

**Engine:** `RepoVerse/backend/src/services/analyzer/evolution.ts`  
**GitHub Helpers:** `fetchCommitHistory()`, `fetchCommitDetail()` in `src/services/analyzer/fetcher.ts`  
**Controller:** `RepoVerse/backend/src/modules/evolution/evolution.controller.ts`  
**Mounted At:** `/api/v1/evolution/*`

---

## 1. Design Principles
- **Immutable Commit References:** Every analysis pins its `commitSha`. Commit detail calls validate strict 7–40 hex SHA format.
- **No Fabricated History:** `GET /evolution/repos/:id/history` reports only actually recorded completed analyses with an explicit `completeness` indicator (`none | single_snapshot | multi_snapshot`).
- **Full Stack Reuse:** Reuses `loadBuiltGraph()`, **Architectural X-Ray** (`getOrComputeArchitecture()`), **Change Impact Simulator** (`simulateChangeImpact()`), **Technical Debt Radar** (`getOrComputeDebt()` / `compareDebtReports()`), and existing GitHub credential fallback ladder.

---

## 2. API Endpoints
- `GET /api/v1/evolution/repos/:id/commits?page=&limit=`
- `GET /api/v1/evolution/repos/:id/commits/:sha`
- `POST /api/v1/evolution/repos/:id/commits/:sha/analyze` (`{ explain?: boolean }`)
- `GET /api/v1/evolution/repos/:id/history`
- `GET /api/v1/evolution/compare/:baseId/:headId`
- `GET /api/v1/evolution/compare/:baseId/:headId/architecture`
- `GET /api/v1/evolution/compare/:baseId/:headId/export?format=json|markdown`

---

## 3. Grounded AI Commit Explanations
When `explain: true` and Anthropic is configured:
- Commit messages and filenames are marked as untrusted data.
- Responses are Zod-validated (`commitExplanationSchema`) and billed to `AiUsage`.
- Never invents developer intent or claims a commit caused a bug without evidence.
