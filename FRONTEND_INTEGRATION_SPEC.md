# RepoVerse Frontend Integration Specification

**Verified directly against `RepoVerse/backend/src/**` (no assumed contracts).**

---

## 1. Local Development Setup & Vite Proxy (Critical)
- Backend runs on `http://localhost:5000` (API base: `/api/v1`).
- Frontend runs on `http://localhost:5173`.
- **Cookie & CORS rule:** The refresh cookie (`refresh_token`) is `HttpOnly; SameSite=Strict; path=/api/v1/auth; Secure (in production)`.
  - CORS allowlist defaults to `http://localhost:5173,http://localhost:3000` with `credentials: true`.
  - **Recommended:** Configure Vite's dev proxy for `/api` and `/socket.io` (with `ws: true`) to `http://localhost:5000` so auth cookies are same-origin during development.
- **Axios client requirements:**
  - `baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1'`
  - `withCredentials: true` (required for `refresh_token` cookie on `/auth/refresh` and `/auth/logout`).
  - Echo or inspect `X-Request-Id` response header for error reporting/debugging.

---

## 2. Authentication & Token Lifecycle
- **Access token (`15m`):** Stored **in memory only** (Zustand store or module-level `tokenStore` — never `localStorage`/`sessionStorage`). Sent as `Authorization: Bearer <accessToken>`.
- **Refresh token (`7d`):** Stored strictly in `HttpOnly` cookie `refresh_token` (`path=/api/v1/auth`, `SameSite=Strict`).
- **Session revocation:** `requireAuth` checks `payload.sid` against active unused/unexpired refresh tokens in MongoDB — logging out or revoking a session immediately invalidates the access token (`401 TOKEN_INVALID`).
- **Axios 401 refresh interceptor rules:**
  1. Trigger refresh **only once per concurrent burst** (single-flight promise queue).
  2. Call `POST /api/v1/auth/refresh` (with credentials) on `401 TOKEN_EXPIRED`.
  3. On refresh failure (`401`), clear in-memory token store and redirect to `/login`.
  4. Never retry `/auth/login`, `/auth/register`, or `/auth/refresh` recursively.
- **App bootstrap:** On mount, call `POST /api/v1/auth/refresh` to silently restore a session from the `HttpOnly` cookie before rendering protected routes.
- **Google OAuth 2.0 flow:**
  - Button navigates to `/api/v1/auth/google` (full-page navigation, not Axios).
  - Success redirects to: `${CLIENT_URL}/oauth/callback#accessToken=<jwt>`. Read hash fragment, save token in memory, **immediately strip hash via `window.history.replaceState`**, then call `GET /api/v1/users/me`.
  - Failure redirects to: `${CLIENT_URL}/oauth/callback?error=not_configured|state_mismatch|google_denied`.

---

## 3. Real-Time Updates (Socket.io 4.8)
- **Connect URL:** Same origin (proxied `/socket.io`) or `VITE_SOCKET_URL`.
- **Handshake auth:** `io(url, { auth: { token: accessToken }, withCredentials: true })`. Anonymous sockets are rejected before `connection`.
- **Reconnect on token refresh:** Update `socket.auth = { token: newAccessToken }` and reconnect whenever the access token rotates.
- **Rooms:** Server auto-joins `user:<userId>` (no client `join` event needed or allowed).
- **Event emitted:** `analysis:update`
  ```ts
  {
    analysisId: string;
    repoId: string;
    status: 'queued' | 'fetching' | 'parsing' | 'building_graph' | 'done' | 'failed' | 'cancelled';
    progress: number; // 0-100
    error?: { code: string; message: string };
    summary?: AnalysisSummary;
  }
  ```
- **Cache sync rule:** On `status === 'done'`, invalidate TanStack Query keys for `['analyses', repoId]`, `['analysis', analysisId]`, `['graph', analysisId]`, and `['insights', analysisId]`. Keep HTTP polling (`GET /analyses/:id`) as a fallback if the socket drops.

---

## 4. Standard Response, Error & Pagination Envelopes
- **Success:** `{ success: true, data: T }`
- **Paginated:** `{ success: true, data: T, pagination: { total, page, limit, totalPages } }`
  - **Important shape quirk:**
    - `GET /repos`, `GET /repos/:id/analyses`, `GET /insights/:id/debt/findings` put the array directly in `data`.
    - `GET /github/repos` puts `{ repos: DiscoveredRepo[], query, owner }` inside `data` alongside sibling `pagination`.
- **Error:** `{ success: false, error: { code: string, message: string, fields?: Record<string, string[]>, requestId?: string } }`
- **Ownership isolation:** Cross-user access always returns `404` (never `403`).

---

## 5. Recommended Frontend Stack Assessment
| Tool | Verdict | Notes |
| --- | :---: | --- |
| React + Vite + TypeScript | Approved | Strict mode matching backend |
| Tailwind CSS | Approved | Fast consistent design system |
| TanStack Query | Approved | Ideal for server state, graph snapshots & Socket.io cache invalidation |
| React Router | Approved | Protected routes + `/oauth/callback` |
| Axios | Approved | Needed for single-flight refresh interceptors + `withCredentials` |
| Zustand | Approved | Lightweight in-memory auth token + active node/drawer selection |
| **React Flow (`@xyflow/react`)** | **Recommended** | Best fit for interactive code maps, custom nodes, minimap, zoom/pan, Impact Mode recoloring; pair with `dagre` or `elkjs` for client-side layout. Use Cytoscape.js only if rendering 2,000+ dense edges simultaneously. |
| Framer Motion | Approved | Smooth drawers, command palette, transitions |
| Lucide React | Approved | Clean developer-tool iconography |
| DOMPurify | Approved | Mandatory for sanitizing AI Markdown/HTML output (never render raw HTML) |

---

## 6. Verified Integration Quirks & Blockers
1. **`GET /analyses/:id` wraps the payload:** Response is `data: { analysis: AnalysisDto }`, **not** flat `data: AnalysisDto`.
2. **Graph node key field name mismatch:** `GET /graph/:id` and `GET /graph/:id/node` return `node.id`, while `incoming[]`, `outgoing[]`, and `callers[]` return `key`. Normalize in a small API mapper layer.
3. **`Explanation.source.text`:** Cached explanations contain redacted source text — always render as escaped text nodes / `<pre><code>`, never HTML.
4. **No `localStorage` persistence for repo data:** Keep access tokens, source snippets, and analysis graphs strictly in memory (TanStack Query cache + Zustand).
