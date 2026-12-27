# RepoVerse Backend Test Coverage Report (Phase 7)

**Date:** 2026-12-28  
**Result:** **28 / 28 test suites passed | 164 / 164 tests passed | 0 failures**  
**TypeScript (`npm run typecheck`):** Exit code `0` (`strict: true`, `noUncheckedIndexedAccess: true`)  
**Production Build (`npm run build`):** Exit code `0`  
**Linting:** Not configured (no ESLint/Prettier scripts in `backend/package.json`)

---

## Verified Test Suites (28 files / 164 tests)

| Suite | Tests | Area Covered | Status |
| :--- | :---: | :--- | :---: |
| `tests/ai.test.ts` | 11 | AI explain & Smart Search | Pass |
| `tests/analyzer.test.ts` | 15 | Parser, graph builder, health, cycles | Pass |
| `tests/architecture.test.ts` | 7 | Phase 2 — Architectural X-Ray (unit + API + caching + IDOR) | Pass |
| `tests/askCodebase.test.ts` | 4 | Phase 4 — Ask Your Codebase (CRUD, RAG, grounding, budget) | Pass |
| `tests/auth.test.ts` | 10 | Register, login, refresh rotation, logout | Pass |
| `tests/cors.test.ts` | 3 | CORS allowlist | Pass |
| `tests/cron.test.ts` | 2 | Stale sweep & orphan clone cleanup | Pass |
| `tests/e2e.workflow.test.ts` | 1 | Phase 7 — Full E2E register → ingest → analyze → X-Ray → Impact → Debt → Chat → Evolution → Report → GDPR delete | Pass |
| `tests/embeddings.test.ts` | 8 | Vector indexing, reuse, cosine fallback | Pass |
| `tests/evolution.test.ts` | 2 | Phase 6 — Commits, SHA validation, impact, compare, export | Pass |
| `tests/githubDiscovery.test.ts` | 6 | Public repo discovery | Pass |
| `tests/githubFallback.test.ts` | 6 | Credential fallback ladder | Pass |
| `tests/githubPat.test.ts` | 8 | Encrypted PAT & private repos | Pass |
| `tests/hardening.test.ts` | 8 | Phase 1 — Request ID, metrics, instant revocation, cancel, partial unique index, stale cleanup, cycle fan-in/breakPoint | Pass |
| `tests/health.test.ts` | 2 | `/health` & `/ready` | Pass |
| `tests/impactSimulator.test.ts` | 4 | Phase 3 — Deep chains, symbol/class/module impact, uncertainty, API & Markdown export | Pass |
| `tests/incremental.test.ts` | 4 | Diff-aware SHA-256 refresh | Pass |
| `tests/languages.test.ts` | 5 | Multi-language parsing | Pass |
| `tests/limits.test.ts` | 1 | Queue/analysis caps | Pass |
| `tests/oauth.test.ts` | 5 | Google OAuth CSRF state & linking | Pass |
| `tests/redact.test.ts` | 6 | Secret redaction | Pass |
| `tests/repos.test.ts` | 21 | Repo ingestion, ownership, graph & insights | Pass |
| `tests/sentry.test.ts` | 2 | Sentry event scrubbing | Pass |
| `tests/sessions.test.ts` | 6 | Sessions & brute-force lockout | Pass |
| `tests/socket.test.ts` | 4 | JWT Socket.io progress rooms | Pass |
| `tests/technicalDebt.test.ts` | 3 | Phase 5 — Debt detection, fingerprints, compare, dashboard API, AI remediation | Pass |
| `tests/users.test.ts` | 4 | GDPR export & hard delete | Pass |
| `tests/workspace.test.ts` | 6 | Saved views, pins, JSON/MD reports | Pass |
| **Total** | **164** | **All Phases 0–7** | **100% Pass** |

## Progression Across Audit
- **Initial documented baseline:** 19 suites / 126 tests
- **Phase 0 verified baseline:** 21 suites / 135 tests
- **Phase 7 final verified total:** **28 suites / 164 tests** (+7 new suites, +38 new tests)
