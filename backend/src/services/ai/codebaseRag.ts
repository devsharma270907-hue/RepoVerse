import { GraphNode } from '../../modules/graph/graphNode.model';
import { GraphEdge } from '../../modules/graph/graphEdge.model';
import { FileEmbedding } from '../../modules/graph/fileEmbedding.model';
import { AnalysisDocument } from '../../modules/analyses/analysis.model';
import { getOrComputeArchitecture } from '../../modules/architecture/architecture.controller';
import {
  isEmbeddingsConfigured,
  searchAnalysisEmbeddings,
} from './embeddings';
import { classifyFileLayer } from '../analyzer/architecture';
import { toPosix } from '../analyzer/ignore';
import type {
  ExecutionFlowStep,
  MessageCitation,
} from '../../modules/ai/conversationMessage.model';

/**
 * Hybrid RAG retrieval pipeline (Phase 4 — Ask Your Codebase).
 *
 * Combines:
 *  - Keyword + symbol matching over persisted GraphNode records
 *  - Semantic vector search (Atlas `$vectorSearch` or cosine fallback)
 *  - File summaries from FileEmbedding (never raw source persistence)
 *  - Indexed dependency graph edges (imports, dependents, callers, callees)
 *  - Architectural X-Ray metadata (pattern, layers, entry points)
 *  - Static execution-flow chain hints for "how does X work" questions
 */

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her',
  'was', 'one', 'our', 'out', 'has', 'his', 'how', 'does', 'work', 'works',
  'where', 'what', 'when', 'which', 'who', 'why', 'this', 'that', 'with',
  'from', 'into', 'about', 'code', 'file', 'files', 'repo', 'repository',
  'application', 'app', 'project', 'explain', 'show', 'tell', 'give', 'complete',
  'is', 'in', 'on', 'at', 'to', 'of', 'by', 'an', 'as', 'be', 'it', 'do', 'if',
  'or', 'so', 'no', 'up', 'we', 'my', 'me', 'us', 'am', 'be', 'handle', 'handled',
  'handles', 'used', 'using', 'use', 'find', 'most', 'more', 'list', 'located',
]);

const FLOW_QUERY_RE = /\b(flow|login|signup|register|auth|endpoint|request|called|pipeline|lifecycle|move|data|how does|what happens)\b/i;
const ARCH_QUERY_RE = /\b(architecture|structure|structured|layers?|modules?|pattern|overview|entry\s*points?|organized)\b/i;

const MAX_EVIDENCE_ITEMS = 10;

export interface RetrievedEvidence {
  nodeKey: string;
  kind: string;
  path: string;
  symbol?: string;
  startLine?: number;
  endLine?: number;
  layer: string;
  fanIn: number;
  fanOut: number;
  score: number;
  matchedBy: string[];
  summary?: string;
  why: string;
  certainty: 'confirmed' | 'inferred';
}

export interface RetrievalResult {
  query: string;
  tokens: string[];
  isFlowQuery: boolean;
  isArchitectureQuery: boolean;
  semanticUsed: boolean;
  hasSufficientEvidence: boolean;
  evidence: RetrievedEvidence[];
  relatedDependencies: string[];
  dependencyContextLines: string[];
  architectureSummary: string;
  executionFlowHints: ExecutionFlowStep[];
  limitations: string[];
}

const SYNONYMS: Record<string, string[]> = {
  authentication: ['auth', 'login', 'session'],
  auth: ['authentication', 'login', 'session'],
  authorize: ['auth', 'permission', 'role'],
  authorization: ['auth', 'permission', 'role'],
  database: ['db', 'model', 'schema', 'mongo', 'redis', 'sql'],
  db: ['database', 'model', 'redis'],
  routes: ['route', 'router', 'endpoint'],
  routing: ['route', 'router'],
  endpoints: ['route', 'router', 'api'],
  coupling: ['import', 'require', 'depend'],
  coupled: ['import', 'require', 'depend'],
  errors: ['error', 'exception'],
  cookies: ['cookie', 'session'],
  sessions: ['session', 'cookie', 'auth'],
  tests: ['test', 'spec'],
  examples: ['example', 'demo'],
};

export function extractQueryTokens(query: string): string[] {
  const raw = query
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  const expanded = new Set<string>(raw);
  for (const t of raw) {
    const syns = SYNONYMS[t];
    if (syns) {
      for (const s of syns) expanded.add(s);
    }
    // Simple trailing plural normalization (e.g. "controllers" → "controller")
    if (t.length > 4 && t.endsWith('s') && !t.endsWith('ss')) {
      expanded.add(t.slice(0, -1));
    }
  }
  return [...expanded];
}

export async function retrieveCodebaseEvidence(
  analysis: AnalysisDocument,
  query: string
): Promise<RetrievalResult> {
  const analysisId = String(analysis._id);
  const tokens = extractQueryTokens(query);
  const isFlowQuery = FLOW_QUERY_RE.test(query);
  const isArchitectureQuery = ARCH_QUERY_RE.test(query);

  // 1. Load graph nodes for keyword & symbol retrieval
  const nodes = await GraphNode.find({ analysisId: analysis._id })
    .select('key kind path name loc endLine fanIn fanOut exported')
    .lean();

  const nodesByKey = new Map(nodes.map((n) => [String(n.key), n]));
  const symbolsByPath = new Map<string, typeof nodes>();
  for (const n of nodes) {
    if ((n.kind === 'class' || n.kind === 'function' || n.kind === 'method') && n.path) {
      const p = toPosix(String(n.path));
      const list = symbolsByPath.get(p) ?? [];
      list.push(n);
      symbolsByPath.set(p, list);
    }
  }

  // 2. Architectural X-Ray context (cached per analysisId)
  let architectureSummary = 'Architecture overview unavailable.';
  let entryPointPaths = new Set<string>();
  try {
    const { report } = await getOrComputeArchitecture(analysis);
    entryPointPaths = new Set(report.entryPoints.map((e) => e.path));
    architectureSummary = [
      `Primary pattern: ${report.primaryPattern} (confidence ${Math.round(report.patternConfidence * 100)}%)`,
      `Layers: ${report.layers.map((l) => `${l.layer} (${l.fileCount} files)`).join(', ') || '(none)'}`,
      `Entry points: ${report.entryPoints.slice(0, 5).map((e) => e.path).join(', ') || '(none)'}`,
      `Modularity score: ${report.metrics.modularityScore}/100, cycles: ${report.metrics.circularRelationshipCount}`,
    ].join('\n');
  } catch {
    // Non-fatal — retrieval continues with graph nodes
  }

  // 3. Keyword + symbol scoring
  const scored = new Map<string, RetrievedEvidence>();

  const ensureEntry = (key: string): RetrievedEvidence | null => {
    const existing = scored.get(key);
    if (existing) return existing;
    const node = nodesByKey.get(key);
    if (!node || !node.path) return null;
    const p = toPosix(String(node.path));
    const syms = (symbolsByPath.get(p) ?? []).map((s) => ({
      key: String(s.key),
      kind: s.kind as 'class' | 'function' | 'method',
      path: p,
      name: s.name ? String(s.name) : undefined,
      fanIn: Number(s.fanIn ?? 0),
      fanOut: Number(s.fanOut ?? 0),
    }));
    const layer = classifyFileLayer(p, syms).layer;
    const entry: RetrievedEvidence = {
      nodeKey: key,
      kind: String(node.kind),
      path: p,
      ...(node.name ? { symbol: String(node.name) } : {}),
      ...(node.kind !== 'file' && node.loc ? { startLine: Number(node.loc) } : {}),
      ...(node.kind !== 'file' && node.endLine ? { endLine: Number(node.endLine) } : {}),
      layer,
      fanIn: Number(node.fanIn ?? 0),
      fanOut: Number(node.fanOut ?? 0),
      score: 0,
      matchedBy: [],
      why: '',
      certainty: 'confirmed',
    };
    scored.set(key, entry);
    return entry;
  };

  for (const node of nodes) {
    if (!node.path) continue;
    const key = String(node.key);
    const name = String(node.name ?? '').toLowerCase();
    const p = toPosix(String(node.path)).toLowerCase();

    let kwScore = 0;
    const reasons: string[] = [];

    for (const token of tokens) {
      if (name && name === token) {
        kwScore += 60;
        reasons.push(`exact symbol match '${token}'`);
      } else if (name && name.includes(token)) {
        kwScore += 35;
        reasons.push(`symbol contains '${token}'`);
      }
      if (p.includes(token)) {
        kwScore += 20;
        reasons.push(`path contains '${token}'`);
      }
    }

    // For architecture overview questions, surface entry points and high-fan-in hubs
    if (isArchitectureQuery && (entryPointPaths.has(toPosix(String(node.path))) || Number(node.fanIn ?? 0) >= 2)) {
      if (node.kind === 'file') {
        kwScore += entryPointPaths.has(toPosix(String(node.path))) ? 30 : 12;
        reasons.push(
          entryPointPaths.has(toPosix(String(node.path)))
            ? 'application entry point'
            : `architectural hub (fanIn=${Number(node.fanIn ?? 0)})`
        );
      }
    }

    if (kwScore > 0) {
      const entry = ensureEntry(key);
      if (entry) {
        entry.score += kwScore;
        entry.matchedBy.push('keyword');
        entry.why = reasons.slice(0, 2).join('; ');
      }
    }
  }

  // 4. Semantic vector retrieval (when configured & indexed)
  let semanticUsed = false;
  if (isEmbeddingsConfigured()) {
    try {
      const hits = await searchAnalysisEmbeddings(analysisId, query, 10);
      for (const hit of hits) {
        const key = `file:${toPosix(hit.path)}`;
        const entry = ensureEntry(key);
        if (!entry) continue;
        semanticUsed = true;
        const semPoints = Math.round(Math.max(0, Math.min(1, hit.score)) * 45);
        entry.score += semPoints;
        if (!entry.matchedBy.includes('semantic')) entry.matchedBy.push('semantic');
        entry.why = entry.why
          ? `${entry.why}; semantically relevant`
          : 'semantically similar file summary';
      }
    } catch {
      // Non-fatal fallback to keyword + graph
    }
  }

  const evidence = [...scored.values()]
    .sort((a, b) => b.score - a.score || b.fanIn - a.fanIn || a.nodeKey.localeCompare(b.nodeKey))
    .slice(0, MAX_EVIDENCE_ITEMS);

  // 5. Enrich top files with stored FileEmbedding summary text (if present)
  const filePaths = [...new Set(evidence.map((e) => e.path))];
  if (filePaths.length > 0) {
    const summaries = await FileEmbedding.find({
      analysisId: analysis._id,
      path: { $in: filePaths },
    })
      .select('path text')
      .lean();
    const summaryByPath = new Map(summaries.map((s) => [toPosix(s.path), s.text]));
    for (const item of evidence) {
      const s = summaryByPath.get(item.path);
      if (s) item.summary = s;
    }
  }

  // 6. Dependency graph context via indexed $or query for ONLY top evidence keys
  const lookupKeys = [
    ...new Set(evidence.flatMap((e) => [e.nodeKey, `file:${e.path}`])),
  ];
  const edges =
    lookupKeys.length > 0
      ? await GraphEdge.find({
          analysisId: analysis._id,
          $or: [{ from: { $in: lookupKeys } }, { to: { $in: lookupKeys } }],
        })
          .select('from to kind')
          .limit(120)
          .lean()
      : [];

  const relatedDepsSet = new Set<string>();
  const dependencyContextLines: string[] = [];
  for (const edge of edges.slice(0, 40)) {
    const certainty = edge.kind === 'imports' || edge.kind === 'defines' ? 'confirmed' : 'inferred';
    dependencyContextLines.push(`${edge.from} --[${edge.kind}, ${certainty}]--> ${edge.to}`);
    relatedDepsSet.add(`${edge.from} -> ${edge.to} (${edge.kind})`);
  }

  // 7. Static execution-flow hints (ordered by layer for flow queries)
  const layerOrder: Record<string, number> = {
    frontend: 1,
    api: 2,
    middleware: 3,
    auth: 3,
    controllers: 4,
    services: 5,
    database: 6,
    utilities: 7,
    config: 7,
    shared: 7,
    backend: 2,
    core: 5,
  };
  const executionFlowHints: ExecutionFlowStep[] = isFlowQuery
    ? [...evidence]
        .sort((a, b) => (layerOrder[a.layer] ?? 5) - (layerOrder[b.layer] ?? 5))
        .slice(0, 6)
        .map((item, idx) => ({
          step: idx + 1,
          path: item.path,
          ...(item.symbol ? { symbol: item.symbol } : {}),
          layer: item.layer,
          certainty: 'inferred',
          description: item.why || `Participates in '${item.layer}' layer`,
        }))
    : [];

  const hasSufficientEvidence = evidence.length > 0;
  const limitations: string[] = [];
  if (!semanticUsed) {
    limitations.push('Semantic vector search was not active; retrieval used keyword, symbol, and graph signals.');
  }
  if (!hasSufficientEvidence) {
    limitations.push('No matching files, symbols, or dependencies were found in the persisted analysis graph for this question.');
  }
  limitations.push('Answers are grounded in static graph metadata, commit SHA, and file summaries — runtime execution is not simulated.');

  return {
    query,
    tokens,
    isFlowQuery,
    isArchitectureQuery,
    semanticUsed,
    hasSufficientEvidence,
    evidence,
    relatedDependencies: [...relatedDepsSet].slice(0, 15),
    dependencyContextLines,
    architectureSummary,
    executionFlowHints,
    limitations,
  };
}

/** Converts retrieved items into strict, grounded citations. */
export function buildCitationsFromEvidence(
  evidence: RetrievedEvidence[],
  max = 6
): MessageCitation[] {
  return evidence.slice(0, max).map((e) => ({
    nodeKey: e.nodeKey,
    path: e.path,
    ...(e.symbol ? { symbol: e.symbol } : {}),
    ...(e.startLine ? { startLine: e.startLine } : {}),
    ...(e.endLine ? { endLine: e.endLine } : {}),
    why: e.why || 'Matched query against analysis graph',
    certainty: e.certainty,
  }));
}
