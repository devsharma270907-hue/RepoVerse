# Change Impact Simulator — Technical Documentation

**Engine:** `RepoVerse/backend/src/services/analyzer/impactSimulator.ts`  
**Model:** `RepoVerse/backend/src/modules/insights/impactReport.model.ts`  
**Controller:** `RepoVerse/backend/src/modules/insights/impactSimulator.controller.ts`  
**Mounted Under:** `/api/v1/insights/:id/impact/*` (preserving existing `GET /insights/:id/impact`)

---

## 1. Purpose & Non-Claims
Estimates the static **blast radius** of a hypothetical code change using the existing `BuiltGraph` (`GraphNode` + `GraphEdge`) and Architectural X-Ray layer classifications.
- Does **not** execute repository code or simulate runtime behavior.
- Impact risk scores reflect **potential blast radius**, not probability of failure.
- Explicitly distinguishes **confirmed** structural edges (`imports`, `defines`) from **inferred** best-effort edges (`calls`, `extends`).

---

## 2. Supported Scopes & Change Types
- **Scopes:** `file`, `symbol`, `class`, `module` (auto-detected from target key/path or supplied explicitly).
- **Hypothetical Change Types:**
  - `modify_signature`
  - `remove_method`
  - `rename_symbol`
  - `change_module_interface`
  - `remove_import`
  - `change_class_implementation`

---

## 3. Explainable Risk Engine
Computes `risk.score` (0–100), `risk.category` (`low | medium | high | critical`), `risk.parsingConfidence` (0–1), and itemized `risk.reasons[]` using:
- Baseline weight of the hypothetical `changeType`
- Number of direct and transitive dependents
- Maximum propagation depth
- Direct fan-in / fan-out
- Architectural importance (core layers: `database`, `auth`, `middleware`, `config`, `shared`, `services`)
- Circular dependency participation
- Target resolution / parsing certainty (caps score and flags uncertainty when target is unresolved)

---

## 4. API Endpoints
- `POST /api/v1/insights/:id/impact/simulate`
- `GET /api/v1/insights/:id/impact/explore?target=<key>&maxDepth=3`
- `GET /api/v1/insights/:id/impact/reports`
- `GET /api/v1/insights/:id/impact/reports/:reportId`
- `GET /api/v1/insights/:id/impact/reports/:reportId/export?format=json|markdown`

---

## 5. Lifecycle & Privacy Integration
- Persisted `ImpactReport` documents store derived dependency results only — never raw source code.
- Cleaned up by `cleanupAnalysisArtifacts()` on analysis cancel/fail/timeout and hard-deleted by GDPR `deleteAccount()`.
