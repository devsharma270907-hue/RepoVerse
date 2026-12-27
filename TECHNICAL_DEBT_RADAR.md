# Technical Debt Radar — Technical Documentation

**Engine:** `RepoVerse/backend/src/services/analyzer/technicalDebt.ts`  
**Cache Model:** `RepoVerse/backend/src/modules/insights/debtSnapshot.model.ts`  
**Controller:** `RepoVerse/backend/src/modules/insights/technicalDebt.controller.ts`  
**Mounted Under:** `/api/v1/insights/:id/debt*` (alongside preserved `GET /insights/:id/health`)

---

## 1. Design Principles
- **Builds on Code Health Score:** Reuses `scoreFiles()` and `repoHealthScore()` without modifying existing health endpoints.
- **Distinct Metric:** `totalDebtScore` (0–100) and per-finding `priority` (0–100) are kept distinct from `repoHealthScore`.
- **No False Certainty:** Heuristic detections are explicitly marked `heuristic: true` and framed as maintenance candidates, never confirmed defects.
- **Stable Fingerprints:** Finding IDs are `sha256(code|path|symbol).slice(0, 16)` so historical comparisons track findings across line shifts.

---

## 2. Detection Categories
- `complexity`: `HIGH_COMPLEXITY`
- `size`: `LARGE_FILE`, `LARGE_CLASS`, `LONG_FUNCTION`
- `signature`: `TOO_MANY_PARAMS`
- `coupling`: `HIGH_FAN_IN`, `HIGH_FAN_OUT`
- `cycles`: `CIRCULAR_DEPENDENCY`
- `dead_code`: `DEAD_FILE_CANDIDATE`, `DEAD_SYMBOL_CANDIDATE`
- `duplication`: `DUPLICATE_SYMBOL_PATTERN` (heuristic repeated structural signatures)
- `architecture`: `UNEXPECTED_LAYER_DEPENDENCY`, `ARCHITECTURAL_BOTTLENECK`

---

## 3. Explainable Priority Model
Every finding includes `priorityBreakdown`:
- `severityBase` (`low: 18`, `medium: 36`, `high: 56`, `critical: 72`)
- `complexityFactor` (0–12)
- `architecturalFactor` (+10 for core layers: `database`, `auth`, `middleware`, `config`, `shared`, `services`)
- `dependentFactor` (0–14 based on fan-in)
- `confidenceFactor` (adjustment from detection confidence)

---

## 4. Historical Tracking & AI Remediation
- `GET /insights/:id/debt/compare/:otherAnalysisId` compares two owned analyses into `newlyIntroduced`, `resolved`, `persistent`, `increasedSeverity`, and `decreasedSeverity`.
- `POST /insights/:id/debt/findings/:findingId/remediate` calls Claude with untrusted-data prompt hardening, returns `explanation`, `suggestedSteps`, `tradeOffs`, and `disclaimer` with `applied: false`. Protected by `aiRateLimit` and `aiBudget`.

---

## 5. Lifecycle & Privacy Integration
- `DebtSnapshot` stores derived findings/metrics only — never raw source code.
- Cleaned up on analysis cancellation/failure/timeout (`cleanupAnalysisArtifacts()`) and hard-deleted by GDPR `deleteAccount()`.
