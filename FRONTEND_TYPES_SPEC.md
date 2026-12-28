# RepoVerse Frontend TypeScript Contracts

Copy directly into `frontend/src/types/api.ts` (matches verified backend serializers).

```ts
export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiPaginated<T> extends ApiSuccess<T> {
  pagination: ApiPagination;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    fields?: Record<string, string[]>;
    requestId?: string;
  };
}

export interface GithubTokenStatus {
  connected: boolean;
  hint?: string;
  scopes?: string[];
  updatedAt?: string;
}

export interface UserDto {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  githubToken?: GithubTokenStatus;
}

export interface SessionInfo {
  id: string;
  createdAt: string;
  expiresAt: string;
  lastUsedAt?: string;
  userAgent?: string;
  current: boolean;
}

export interface RepoDto {
  id: string;
  owner: string;
  name: string;
  url: string;
  branch: string;
  defaultBranch?: string;
  sizeKb?: number;
  isPrivate: boolean;
  createdAt: string;
}

export interface DiscoveredRepo {
  id: number;
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  url: string;
  stars: number;
  forks: number;
  language: string | null;
  isPrivate: boolean;
  defaultBranch: string;
  updatedAt: string;
}

export type AnalysisStatus =
  | 'queued'
  | 'fetching'
  | 'parsing'
  | 'building_graph'
  | 'done'
  | 'failed'
  | 'cancelled';

export type FailureCategory =
  | 'user_error'
  | 'github'
  | 'timeout'
  | 'resource_limit'
  | 'internal'
  | 'cancelled';

export interface AnalysisSummary {
  fileCount: number;
  symbolCount: number;
  cycleCount: number;
  healthScore: number;
  skippedLarge: number;
  truncated: boolean;
  languages: Array<{ ext: string; count: number }>;
  diff?: {
    reusedFiles: number;
    changedFiles: number;
    addedFiles: number;
    deletedFiles: number;
  };
  embeddedFiles?: number;
}

export interface AnalysisDto {
  id: string;
  repoId: string;
  status: AnalysisStatus;
  progress: number;
  attempts: number;
  commitSha?: string;
  error: { code: string; message: string } | null;
  failureCategory: FailureCategory | null;
  summary: AnalysisSummary | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  cancelledAt: string | null;
}

export interface GraphNodeDto {
  id: string; // note: node key (`file:...` | `sym:...`)
  kind: 'repo' | 'file' | 'class' | 'function' | 'method';
  path: string | null;
  name: string | null;
  loc: number | null;
  exported: boolean | null;
  fanIn: number;
  fanOut: number;
  endLine: number | null;
  paramCount: number | null;
  complexity: number | null;
}

export interface GraphEdgeDto {
  from: string;
  to: string;
  kind: 'defines' | 'imports' | 'calls' | 'extends';
}

export interface GraphNeighbourDto {
  key: string; // note: neighbours use `key`, whereas `node` uses `id`
  kind: string | null;
  path: string | null;
  name: string | null;
  loc: number | null;
  edgeKind: 'defines' | 'imports' | 'calls' | 'extends';
}

export interface TreeNodeDto {
  name: string;
  path: string;
  type: 'dir' | 'file';
  loc?: number;
  fanIn?: number;
  fanOut?: number;
  symbolCount?: number;
  children?: TreeNodeDto[];
}

export interface CycleInfoDto {
  path: string[];
  length: number;
  severity: 'low' | 'medium' | 'high';
  breakPoint?: { from: string; to: string };
}

export interface AiExplanationDto {
  nodeKey: string;
  kind: string;
  cached: boolean;
  explanation: {
    summary: string;
    keyPoints: string[];
    potentialIssues: string[];
  };
  source: {
    path: string;
    startLine: number;
    endLine: number;
    truncated: boolean;
    text?: string;
  };
  graphContext?: {
    imports: string[];
    dependents: string[];
    callers: string[];
    callees: string[];
  };
  redactions?: number;
  modelVersion: string;
  generatedAt: string;
}

export interface SmartSearchResultDto {
  nodeKey: string;
  kind: string;
  path: string | null;
  name: string | null;
  why: string;
}

export interface AnalysisUpdateEvent {
  analysisId: string;
  repoId: string;
  status: AnalysisStatus;
  progress: number;
  error?: { code: string; message: string };
  summary?: AnalysisSummary;
}
```
