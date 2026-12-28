# RepoVerse Frontend Gap Analysis

## 1. Endpoints Present & Ready (No Backend Work Needed)
- Full email/password + Google OAuth + refresh rotation + logout + session management.
- Encrypted GitHub PAT connection & private repo support.
- Repo discovery, registration, refresh, history, soft delete.
- Analysis polling, **cancellation (`POST /analyses/:id/cancel`)**, real-time Socket.io updates, report export.
- Full graph, tree, node inspector, reverse callers.
- Cycles (with `breakPoint`), Health Score, BFS Impact.
- Architectural X-Ray (7 endpoints, cached).
- Change Impact Simulator (5 endpoints, persisted reports + Markdown/JSON export).
- Ask Your Codebase (6 endpoints, grounded citations + execution flow).
- Technical Debt Radar (8 endpoints, paginated/filterable + compare + AI remediation).
- Repository Evolution (7 endpoints, commit history/detail/impact + history + version compare + export).
- Workspace saved views & pinned findings.

## 2. Nice-to-Have Missing Endpoints (Non-Blocking for MVP Frontend)
| Missing Endpoint | Workaround in Frontend Today | Priority |
| --- | --- | :---: |
| `GET /api/v1/ai/usage` (current month token usage vs budget) | Handle `429 AI_BUDGET_EXCEEDED` gracefully with toast/banner | Medium |
| `PATCH /api/v1/users/me` (edit display name) | Display read-only profile name | Low |
| `POST /api/v1/auth/change-password` / password reset | Not in v1 scope | Low |
| `GET /api/v1/repos/:id/latest-analysis` | Call `GET /repos/:id/analyses?page=1&limit=1` | Low |
| `DELETE /api/v1/analyses/:id` | Hide failed runs client-side if desired | Low |

## 3. Contract Quirks to Handle in Frontend API Layer
1. **`GET /analyses/:id`** returns `{ success: true, data: { analysis: AnalysisDto } }` (unwrap `.data.analysis`).
2. **`GET /github/repos`** returns `{ success: true, data: { repos: DiscoveredRepo[], query, owner }, pagination }`, whereas `GET /repos` returns `{ success: true, data: RepoDto[], pagination }`.
3. **Graph key naming:** `node` uses `.id`; `incoming[]`, `outgoing[]`, and `callers[]` use `.key`.
4. **Local dev cookies:** Must use Vite dev proxy for `/api` and `/socket.io` so `SameSite=Strict` refresh cookie works on `localhost`.

## 4. Environment / External Prerequisites for Live Testing
- `ANTHROPIC_API_KEY` unset in local `.env` → AI Explain returns `503 AI_NOT_CONFIGURED`; Ask Your Codebase and Smart Search degrade cleanly to deterministic keyword/graph results.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` unset in local `.env` → Hide or gracefully disable the "Continue with Google" button if `/auth/google` returns `404`.
- `GITHUB_TOKEN` unset in local `.env` → Public repos work up to GitHub's 60 req/hr unauthenticated limit; prompt users to add a PAT in Settings for private repos or higher limits.
