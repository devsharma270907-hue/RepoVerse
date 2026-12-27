# Ask Your Codebase — Technical Documentation

**RAG Service:** `RepoVerse/backend/src/services/ai/codebaseRag.ts`  
**Models:** `conversation.model.ts`, `conversationMessage.model.ts`  
**Controller:** `RepoVerse/backend/src/modules/ai/conversation.controller.ts`  
**Mounted Under:** `/api/v1/ai/*` (alongside existing `/explain` and `/search`)

---

## 1. Hybrid Retrieval Pipeline
Combines 6 signals without re-parsing source files:
1. **Keyword & Symbol Search:** Exact/partial matching over `GraphNode` (`key`, `name`, `path`, `loc`, `endLine`).
2. **Semantic Vector Search:** Reuses `searchAnalysisEmbeddings()` (Atlas `$vectorSearch` with TTL-backed cosine fallback).
3. **File Summaries:** Enriches top hits with stored `FileEmbedding.text` (derived summaries only).
4. **Dependency Graph Context:** Indexed `$or` query over `GraphEdge` for top retrieved nodes only.
5. **Architectural X-Ray Metadata:** Injects cached pattern, confidence, layers, and entry points.
6. **Execution-Flow Hints:** Orders retrieved components across architectural layers (`frontend → api → middleware/auth → controllers → services → database`) for flow-oriented queries.

---

## 2. Grounding & Safety Guarantees
- **Zero Hallucinated Citations:** Citations and execution-flow steps returned by Claude are filtered strictly against the retrieved evidence set.
- **Insufficient Evidence Gate:** If retrieval finds zero matching evidence, the endpoint returns `insufficientEvidence: true` **without** invoking Claude or charging tokens.
- **Prompt-Injection Hardening:** Repository metadata is explicitly marked as untrusted data in system and user prompts.
- **Strict Zod Validation:** Model output is validated against `codebaseAnswerOutputSchema`.
- **Controlled Context Window:** Sends at most the last 6 messages (`MAX_HISTORY_CHARS = 4000`) plus top 10 evidence items.
- **Route-Scoped Body Limit:** `POST /conversations/:conversationId/messages` allows `32kb` while keeping the global API limit at `10kb`.
- **AI Budget & Rate Limits:** Protected by `requireAuth`, `aiRateLimit`, and `aiBudget`; records usage as `kind: 'chat'` in `AiUsage`.

---

## 3. API Endpoints
- `POST /api/v1/ai/analyses/:id/conversations`
- `GET /api/v1/ai/analyses/:id/conversations`
- `GET /api/v1/ai/conversations/:conversationId`
- `DELETE /api/v1/ai/conversations/:conversationId`
- `GET /api/v1/ai/conversations/:conversationId/evidence?query=<text>`
- `POST /api/v1/ai/conversations/:conversationId/messages`
