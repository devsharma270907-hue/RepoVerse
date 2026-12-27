# Architectural X-Ray — Technical Documentation

**Module:** `RepoVerse/backend/src/services/analyzer/architecture.ts`  
**Cache Model:** `RepoVerse/backend/src/modules/architecture/architectureSnapshot.model.ts`  
**Controller:** `RepoVerse/backend/src/modules/architecture/architecture.controller.ts`  
**Mounted Under:** `/api/v1/insights/:id/architecture*`

---

## 1. Design Principles
- **Single Graph Source of Truth:** Built directly on top of the existing `BuiltGraph` (`GraphNode` + `GraphEdge`) — zero parallel graph engines and zero file re-parsing.
- **Evidence-First Classification:** Layers, entry points, patterns, and findings all carry confidence scores and supporting evidence. No architectural pattern is claimed solely from a folder name.
- **No Raw Source Storage:** Only derived structural metadata is cached in `ArchitectureSnapshot`.
- **Owner-Isolated & Cached:** Every endpoint uses `getDoneAnalysisOrThrow()` (`assertOwnership` → `404` on cross-user access) and lazily caches the report per `(analysisId, version)`.

---

## 2. Capabilities

### Layer Detection (14 classes)
`frontend`, `api`, `controllers`, `services`, `database`, `auth`, `middleware`, `config`, `utilities`, `shared`, `tests`, `build_deploy`, `backend`, `core`.

Classification combines:
- Path segment matching (e.g., `routes/`, `services/`, `models/`)
- Filename conventions (e.g., `*.controller.ts`, `*.model.ts`, `*.routes.ts`)
- UI extensions (`.tsx`, `.jsx`, `.vue`, `.svelte`, `.astro`)
- Extracted symbol evidence (e.g., `requireAuth`, `connectDB`, `use*` hooks)

### Entry-Point Detection
Detects `app_entry`, `server_startup`, `main_function`, `route_registration`, `bootstrap`, and `initialization` files using startup filenames, declared symbols (`main`, `startServer`, `createApp`, `bootstrap`, `registerRoutes`), and call topology (`fanIn === 0 && fanOut > 0`).

### Module Roles & Relationships
Modules are grouped dynamically across monorepos (`apps/*`, `packages/*`), modular monoliths (`src/modules/*`), layered repos (`src/<layer>`), and flat repos (`root`).
- Roles: `entrypoint`, `hub`, `orchestrator`, `leaf`, `isolated`, `standard`
- Relationships: module-to-module (`weight`, `crossLayer`, `unexpected`, `isCircular`) and layer-to-layer dependency matrices.

### Pattern Detection
Scores and ranks:
`layered`, `mvc`, `clean`, `hexagonal`, `modular_monolith`, `microservices`, `monorepo`, `component_frontend`, and `unstructured` (graceful fallback).

### Architectural Findings
- `UNEXPECTED_LAYER_DEPENDENCY` (e.g., `database → controllers`, `utilities → services`, `shared → api`)
- `CIRCULAR_ARCHITECTURE` (multi-module cycles mapped from Tarjan SCCs)
- `ARCHITECTURAL_BOTTLENECK` (high fan-in hub modules)
- `HIGH_MODULE_COUPLING` (high combined inter-module degree)
- `ISOLATED_MODULES` (non-test/non-build modules with zero inter-module edges)

---

## 3. API Endpoints
- `GET /api/v1/insights/:id/architecture`
- `GET /api/v1/insights/:id/architecture/layers`
- `GET /api/v1/insights/:id/architecture/modules?layer=&role=`
- `GET /api/v1/insights/:id/architecture/module?module=<id>`
- `GET /api/v1/insights/:id/architecture/relationships`
- `GET /api/v1/insights/:id/architecture/findings?severity=`
- `GET /api/v1/insights/:id/architecture/metrics`

---

## 4. Lifecycle & Privacy Integration
- `cleanupAnalysisArtifacts()` removes `ArchitectureSnapshot` docs when an analysis is cancelled, failed, or swept stale.
- `deleteAccount()` hard-deletes all `ArchitectureSnapshot` docs owned by the deleted user (GDPR erasure).
