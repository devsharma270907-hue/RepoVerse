# RepoVerse Frontend API Map

Base path: `/api/v1` (except `/health`, `/ready`, `/metrics`).

## Operations
| Method | Path | Auth | Success Data Shape |
| --- | --- | --- | --- |
| GET | `/health` | — | `{ status: 'ok' }` |
| GET | `/ready` | — | `{ status: 'ready' }` (`503` if DB down) |
| GET | `/metrics` | — | `{ uptimeSeconds, http, analyses, memoryMb }` |

## Auth (`/auth`)
| Method | Path | Body / Cookie | Success |
| --- | --- | --- | --- |
| POST | `/auth/register` | `{ name, email, password }` | `201` `{ user, accessToken }` + sets `refresh_token` cookie |
| POST | `/auth/login` | `{ email, password }` | `200` `{ user, accessToken }` + sets `refresh_token` cookie |
| POST | `/auth/refresh` | Cookie `refresh_token` | `200` `{ accessToken }` + rotates cookie |
| POST | `/auth/logout` | Cookie `refresh_token` | `200` `{ message: 'Logged out' }` + clears cookie |
| GET | `/auth/google` | Browser redirect | `302` to Google OAuth consent |
| GET | `/auth/google/callback` | Google query params | `302` to `${CLIENT_URL}/oauth/callback#accessToken=<jwt>` |

## Users (`/users`)
| Method | Path | Body | Success |
| --- | --- | --- | --- |
| GET | `/users/me` | — | `{ user: { id, name, email, createdAt, githubToken } }` |
| PUT | `/users/me/github-token` | `{ token }` | `{ githubToken: { connected, hint, scopes, updatedAt } }` |
| DELETE | `/users/me/github-token` | — | `{ githubToken: { connected: false } }` |
| GET | `/users/me/sessions` | — | `{ sessions: SessionInfo[] }` |
| DELETE | `/users/me/sessions/:sessionId` | — | `{ sessionId, revoked: true }` |
| DELETE | `/users/me/sessions` | — | `{ revoked: 'all', message }` |
| GET | `/users/me/export` | — | JSON attachment export |
| DELETE | `/users/me` | `{ confirmation: 'DELETE MY ACCOUNT' }` | `200` `{ message }` + clears cookie |

## Discovery & Repos (`/github`, `/repos`)
| Method | Path | Params / Body | Success |
| --- | --- | --- | --- |
| GET | `/github/repos` | `?q=&owner=&page=&limit=` | `{ repos: DiscoveredRepo[], query, owner }` + `pagination` |
| POST | `/repos` | `{ url, branch? }` | `202` `{ created, repo, analysis, repoId, analysisId, status, progress }` |
| GET | `/repos` | `?page=&limit=` | `RepoDto[]` + `pagination` |
| GET | `/repos/:id` | — | `{ repo: RepoDto }` |
| POST | `/repos/:id/refresh` | — | `202` `{ analysis, repoId, analysisId, status, progress }` (`409` if active) |
| GET | `/repos/:id/analyses` | `?page=&limit=` | `AnalysisDto[]` + `pagination` |
| DELETE | `/repos/:id` | — | `{ id, deleted: true }` |
| GET | `/repos/:id/views` | — | `{ repoId, views: SavedViewDto[] }` |
| POST | `/repos/:id/views` | `{ name, description?, state, isPinned? }` | `201` `{ view: SavedViewDto }` |

## Analyses (`/analyses`)
| Method | Path | Params / Body | Success |
| --- | --- | --- | --- |
| GET | `/analyses/:id` | — | `{ analysis: AnalysisDto }` |
| POST | `/analyses/:id/cancel` | — | `{ analysis: AnalysisDto }` (`409` if terminal) |
| GET | `/analyses/:id/pins` | — | `{ analysisId, pins }` |
| POST | `/analyses/:id/pins` | `{ nodeKey, note? }` | `201` `{ pin }` |
| GET | `/analyses/:id/report` | `?format=json\|markdown` | JSON report or `text/markdown` attachment |

## Graph (`/graph`)
| Method | Path | Query | Success |
| --- | --- | --- | --- |
| GET | `/graph/:id` | `?level=file\|symbol` | `{ analysisId, commitSha, level, nodes, edges }` |
| GET | `/graph/:id/tree` | — | `{ analysisId, fileCount, root: TreeNode }` |
| GET | `/graph/:id/node` | `?node=<key>` | `{ analysisId, node, incoming, outgoing, incomingCount, outgoingCount }` |
| GET | `/graph/:id/callers` | `?node=<key>&depth=1..5` | `{ analysisId, node, depth, callers, count }` |

## Insights (`/insights`)
| Method | Path | Params / Body / Query | Success |
| --- | --- | --- | --- |
| GET | `/insights/:id/cycles` | — | `{ analysisId, cycles, count }` |
| GET | `/insights/:id/health` | — | `{ analysisId, repoScore, files }` |
| GET | `/insights/:id/impact` | `?node=&direction=dependents\|dependencies` | BFS impact result |
| POST | `/insights/:id/impact/simulate` | `{ target, changeType, scope?, maxDepth? }` | `201` simulated impact + `reportId` |
| GET | `/insights/:id/impact/explore` | `?target=&maxDepth=3` | Dependency explorer |
| GET | `/insights/:id/impact/reports` | — | `{ analysisId, reports, count }` |
| GET | `/insights/:id/impact/reports/:reportId` | — | Saved simulation report |
| GET | `/insights/:id/impact/reports/:reportId/export` | `?format=json\|markdown` | JSON or Markdown |
| GET | `/insights/:id/architecture` | — | Architectural X-Ray overview |
| GET | `/insights/:id/architecture/layers` | — | Layers + layer dependency matrix |
| GET | `/insights/:id/architecture/modules` | `?layer=&role=` | Module summaries |
| GET | `/insights/:id/architecture/module` | `?module=<id>` | Single module detail |
| GET | `/insights/:id/architecture/relationships` | — | Module & layer relationships |
| GET | `/insights/:id/architecture/findings` | `?severity=` | Architectural findings |
| GET | `/insights/:id/architecture/metrics` | — | Architecture metrics |
| GET | `/insights/:id/debt` | — | Debt overview |
| GET | `/insights/:id/debt/findings` | `?category=&severity=&path=&heuristic=&sort=&page=&limit=` | `DebtFinding[]` + `pagination` |
| GET | `/insights/:id/debt/findings/:findingId` | — | `{ analysisId, finding, related }` |
| POST | `/insights/:id/debt/findings/:findingId/remediate` | — | Grounded AI remediation (`applied: false`) |
| GET | `/insights/:id/debt/distributions` | — | `{ analysisId, cached, severity, category }` |
| GET | `/insights/:id/debt/hotspots` | — | `{ analysisId, cached, hotspots, count }` |
| GET | `/insights/:id/debt/report` | `?format=json\|markdown` | JSON or Markdown |
| GET | `/insights/:id/debt/compare/:otherAnalysisId` | — | Historical debt diff |

## AI (`/ai`)
| Method | Path | Body / Query | Success |
| --- | --- | --- | --- |
| POST | `/ai/analyses/:id/explain` | `{ node }` | Grounded explanation + `source` + `redactions` |
| POST | `/ai/analyses/:id/search` | `{ query }` | Ranked Smart Search results |
| POST | `/ai/analyses/:id/conversations` | `{ title? }` | `201` `{ conversation }` |
| GET | `/ai/analyses/:id/conversations` | — | `{ analysisId, conversations, count }` |
| GET | `/ai/conversations/:conversationId` | — | `{ conversation, messages }` |
| DELETE | `/ai/conversations/:conversationId` | — | `{ deleted: true, id }` |
| GET | `/ai/conversations/:conversationId/evidence` | `?query=` | Hybrid RAG evidence payload |
| POST | `/ai/conversations/:conversationId/messages` | `{ question }` | `201` `{ userMessage, assistantMessage }` |

## Evolution (`/evolution`)
| Method | Path | Body / Query | Success |
| --- | --- | --- | --- |
| GET | `/evolution/repos/:id/commits` | `?page=&limit=` | `{ repoId, branch, commits, count, page, limit }` |
| GET | `/evolution/repos/:id/commits/:sha` | — | `{ repoId, commit }` |
| POST | `/evolution/repos/:id/commits/:sha/analyze` | `{ explain?: boolean }` | Static commit impact + optional AI explanation |
| GET | `/evolution/repos/:id/history` | — | `{ repoId, points, count, completeness, note }` |
| GET | `/evolution/compare/:baseId/:headId` | — | Full structural/arch/debt comparison |
| GET | `/evolution/compare/:baseId/:headId/architecture` | — | Architecture evolution slice |
| GET | `/evolution/compare/:baseId/:headId/export` | `?format=json\|markdown` | JSON or Markdown |

## Workspace (`/workspace`)
| Method | Path | Body | Success |
| --- | --- | --- | --- |
| GET | `/workspace/views/:id` | — | `{ view }` |
| PATCH | `/workspace/views/:id` | partial view | `{ view }` |
| DELETE | `/workspace/views/:id` | — | deleted confirmation |
| PATCH | `/workspace/pins/:id` | `{ note? }` | `{ pin }` |
| DELETE | `/workspace/pins/:id` | — | deleted confirmation |
