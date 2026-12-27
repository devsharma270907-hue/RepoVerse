import { BuiltGraph, CycleInfo, GraphNodeData, isEntryFile } from './graphBuilder';
import { toPosix } from './ignore';

/**
 * Architectural X-Ray (Phase 2) — deterministic static architecture analyzer.
 *
 * Operates strictly on the persisted/in-memory `BuiltGraph` (no parallel graph
 * system, no file re-parsing, no raw source persistence). Classifies layers,
 * modules, entry points, relationships, likely patterns, and findings — every
 * conclusion carries confidence scores and supporting evidence.
 */

export const ARCHITECTURE_LAYERS = [
  'frontend',
  'api',
  'controllers',
  'services',
  'database',
  'auth',
  'middleware',
  'config',
  'utilities',
  'shared',
  'tests',
  'build_deploy',
  'backend',
  'core',
] as const;

export type ArchitectureLayer = (typeof ARCHITECTURE_LAYERS)[number];

export const ARCHITECTURE_PATTERNS = [
  'mvc',
  'layered',
  'clean',
  'hexagonal',
  'modular_monolith',
  'microservices',
  'monorepo',
  'component_frontend',
  'unstructured',
] as const;

export type ArchitecturePattern = (typeof ARCHITECTURE_PATTERNS)[number];

export type ModuleRole =
  | 'entrypoint'
  | 'hub'
  | 'orchestrator'
  | 'leaf'
  | 'isolated'
  | 'standard';

export interface LayerClassification {
  layer: ArchitectureLayer;
  confidence: number;
  evidence: string[];
}

export interface ArchitectureComponent {
  key: string;
  path: string;
  name: string;
  kind: 'file' | 'class' | 'function' | 'method';
  layer: ArchitectureLayer;
  loc: number;
  fanIn: number;
  fanOut: number;
  exported: boolean;
}

export interface ArchitectureModule {
  id: string;
  name: string;
  path: string;
  primaryLayer: ArchitectureLayer;
  secondaryLayers: ArchitectureLayer[];
  confidence: number;
  role: ModuleRole;
  fileCount: number;
  symbolCount: number;
  loc: number;
  fanIn: number;
  fanOut: number;
  instability: number;
  files: string[];
  entryPoints: string[];
  evidence: string[];
}

export interface ArchitectureLayerSummary {
  layer: ArchitectureLayer;
  moduleCount: number;
  fileCount: number;
  symbolCount: number;
  loc: number;
  incomingDependencies: number;
  outgoingDependencies: number;
  modules: string[];
}

export interface ArchitectureEntryPoint {
  path: string;
  symbol?: string;
  kind:
    | 'app_entry'
    | 'server_startup'
    | 'main_function'
    | 'route_registration'
    | 'bootstrap'
    | 'initialization';
  layer: ArchitectureLayer;
  confidence: number;
  evidence: string[];
}

export interface ModuleRelationship {
  from: string;
  to: string;
  fromLayer: ArchitectureLayer;
  toLayer: ArchitectureLayer;
  weight: number;
  crossLayer: boolean;
  unexpected: boolean;
  isCircular: boolean;
}

export interface LayerRelationship {
  from: ArchitectureLayer;
  to: ArchitectureLayer;
  weight: number;
  unexpected: boolean;
  reason?: string;
}

export interface PatternCandidate {
  pattern: ArchitecturePattern;
  confidence: number;
  evidence: string[];
}

export interface ArchitecturalFinding {
  code: string;
  severity: 'low' | 'medium' | 'high';
  title: string;
  message: string;
  evidence: string[];
  references: {
    modules: string[];
    files: string[];
    symbols: string[];
  };
}

export interface ArchitectureMetrics {
  layerCount: number;
  moduleCount: number;
  fileCount: number;
  symbolCount: number;
  entryPointCount: number;
  moduleRelationshipCount: number;
  layerRelationshipCount: number;
  crossLayerRatio: number;
  circularRelationshipCount: number;
  unexpectedDependencyCount: number;
  isolatedModuleCount: number;
  bottleneckCount: number;
  highCouplingModuleCount: number;
  modularityScore: number; // 0–100
}

export interface ArchitectureReport {
  version: number;
  primaryPattern: ArchitecturePattern;
  patternConfidence: number;
  patterns: PatternCandidate[];
  layers: ArchitectureLayerSummary[];
  modules: ArchitectureModule[];
  entryPoints: ArchitectureEntryPoint[];
  relationships: {
    modules: ModuleRelationship[];
    layers: LayerRelationship[];
  };
  findings: ArchitecturalFinding[];
  metrics: ArchitectureMetrics;
  components: ArchitectureComponent[];
}

// ── Layer classification (path + symbol + import evidence) ────────────────

const FRONTEND_EXTS = new Set(['.tsx', '.jsx', '.vue', '.svelte', '.astro']);

const LAYER_RULES: Array<{
  layer: ArchitectureLayer;
  pathRe: RegExp;
  fileRe?: RegExp;
  symRe?: RegExp;
  weight: number;
  label: string;
}> = [
  {
    layer: 'tests',
    pathRe: /(^|\/)(tests?|__tests__|specs?|e2e)(\/|$)/i,
    fileRe: /\.(test|spec)\.[a-z0-9]+$/i,
    weight: 0.95,
    label: 'test path or spec filename',
  },
  {
    layer: 'build_deploy',
    pathRe: /(^|\/)(\.github|deploy|infra|terraform|k8s|docker|scripts|ci)(\/|$)/i,
    fileRe: /(dockerfile|vite\.config|webpack\.config|tsconfig|vitest\.config|jest\.config|\.tf$|\.sh$)/i,
    weight: 0.85,
    label: 'build/deployment/CI configuration path',
  },
  {
    layer: 'auth',
    pathRe: /(^|\/)(auth|oauth|session|sessions|identity|passport|jwt)(\/|$)/i,
    fileRe: /(auth|oauth|passport|jwt|session|login|token)[a-z0-9._-]*\.[a-z0-9]+$/i,
    symRe: /(login|register|logout|verify.*token|sign.*token|oauth|authenticate|requireAuth)/i,
    weight: 0.88,
    label: 'authentication/session module markers',
  },
  {
    layer: 'middleware',
    pathRe: /(^|\/)(middlewares?|guards?|interceptors?|filters?)(\/|$)/i,
    fileRe: /(middleware|guard|interceptor|rateLimit|sanitize|errorHandler)/i,
    symRe: /(middleware|errorHandler|requireAuth|validate)/i,
    weight: 0.88,
    label: 'request pipeline / middleware markers',
  },
  {
    layer: 'controllers',
    pathRe: /(^|\/)(controllers?|handlers?|presenters?|views?)(\/|$)/i,
    fileRe: /\.(controller|handler|presenter|view)\.[a-z0-9]+$/i,
    weight: 0.86,
    label: 'controller/handler module markers',
  },
  {
    layer: 'api',
    pathRe: /(^|\/)(routes?|routers?|api|endpoints?|graphql|rpc)(\/|$)/i,
    fileRe: /\.(routes?|router|api|resolver)\.[a-z0-9]+$/i,
    symRe: /(registerRoutes|createRouter|mountRoutes|apiRouter)/i,
    weight: 0.84,
    label: 'API / route definition markers',
  },
  {
    layer: 'database',
    pathRe: /(^|\/)(models?|db|database|repositories?|repo|prisma|migrations?|entities?|schemas?|dao)(\/|$)/i,
    fileRe: /\.(model|entity|schema|repository|repo|dao)\.[a-z0-9]+$/i,
    symRe: /(connectDB|disconnectDB|Schema|Repository|findById|findOne)/i,
    weight: 0.86,
    label: 'persistence / data-model markers',
  },
  {
    layer: 'services',
    pathRe: /(^|\/)(services?|usecases?|use-cases?|domain|application|core\/services|analyzer)(\/|$)/i,
    fileRe: /\.(service|usecase|manager|engine|pipeline)\.[a-z0-9]+$/i,
    weight: 0.82,
    label: 'service / business-logic markers',
  },
  {
    layer: 'config',
    pathRe: /(^|\/)(config|configs|settings|env)(\/|$)/i,
    fileRe: /(^|\/)(env|config|settings|constants)\.[a-z0-9]+$/i,
    weight: 0.84,
    label: 'configuration / environment markers',
  },
  {
    layer: 'utilities',
    pathRe: /(^|\/)(utils?|helpers?|tools?|lib)(\/|$)/i,
    fileRe: /\.(util|utils|helper|helpers)\.[a-z0-9]+$/i,
    weight: 0.78,
    label: 'utility / helper markers',
  },
  {
    layer: 'shared',
    pathRe: /(^|\/)(shared|common|types?|contracts?|interfaces?|dto|packages\/shared)(\/|$)/i,
    fileRe: /\.(types?|d|dto|interface|contract)\.[a-z0-9]+$/i,
    weight: 0.8,
    label: 'shared contract / type markers',
  },
  {
    layer: 'frontend',
    pathRe: /(^|\/)(frontend|client|web|ui|components?|pages?|hooks?|store|contexts?|layouts?|screens?|widgets?)(\/|$)/i,
    fileRe: /\.(tsx|jsx|vue|svelte|astro)$/i,
    symRe: /(^use[A-Z]|Component$|Page$|Provider$|Screen$)/,
    weight: 0.86,
    label: 'frontend UI / component markers',
  },
  {
    layer: 'backend',
    pathRe: /(^|\/)(backend|server|api-server|services-api)(\/|$)/i,
    fileRe: /(^|\/)(server|app|wsgi|asgi)\.[a-z0-9]+$/i,
    weight: 0.65,
    label: 'backend / server path marker',
  },
];

function extOf(relPath: string): string {
  const base = toPosix(relPath).split('/').pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot <= 0 ? '' : base.slice(dot).toLowerCase();
}

export function classifyFileLayer(
  relPath: string,
  symbols: GraphNodeData[]
): LayerClassification {
  const posix = toPosix(relPath);
  const base = posix.split('/').pop() ?? posix;
  const ext = extOf(posix);
  const symNames = symbols.map((s) => s.name ?? '').filter(Boolean);

  const scores = new Map<ArchitectureLayer, { score: number; evidence: string[] }>();
  const bump = (layer: ArchitectureLayer, delta: number, reason: string): void => {
    const existing = scores.get(layer) ?? { score: 0, evidence: [] };
    existing.score += delta;
    if (!existing.evidence.includes(reason)) existing.evidence.push(reason);
    scores.set(layer, existing);
  };

  if (FRONTEND_EXTS.has(ext)) {
    bump('frontend', 0.72, `UI file extension (${ext})`);
  }

  for (const rule of LAYER_RULES) {
    if (rule.pathRe.test(posix)) {
      bump(rule.layer, rule.weight * 0.7, `path matches ${rule.label}`);
    }
    if (rule.fileRe && rule.fileRe.test(base)) {
      bump(rule.layer, rule.weight * 0.65, `filename matches ${rule.label}`);
    }
    if (rule.symRe && symNames.some((n) => rule.symRe!.test(n))) {
      bump(rule.layer, rule.weight * 0.5, `symbols match ${rule.label}`);
    }
  }

  // Prefer specific layers (e.g., auth/controllers/services) over generic `backend`
  if (scores.size > 1 && scores.has('backend')) {
    const backendEntry = scores.get('backend')!;
    backendEntry.score *= 0.6;
  }

  let bestLayer: ArchitectureLayer = 'core';
  let bestScore = 0;
  let bestEvidence: string[] = ['no specific layer signal; grouped as core application code'];

  for (const [layer, entry] of scores.entries()) {
    if (entry.score > bestScore) {
      bestScore = entry.score;
      bestLayer = layer;
      bestEvidence = entry.evidence;
    }
  }

  const confidence =
    bestLayer === 'core'
      ? 0.35
      : Math.min(0.98, Math.round((0.35 + bestScore * 0.5) * 100) / 100);

  return { layer: bestLayer, confidence, evidence: bestEvidence };
}

// ── Module grouping (supports monorepo, MVC, layered, flat repos) ─────────

const GENERIC_ROOTS = new Set(['src', 'app', 'lib', 'source', 'pkg', 'internal']);
const MONOREPO_ROOTS = new Set(['apps', 'packages', 'services', 'libs', 'workspaces']);

export function moduleIdForFile(relPath: string): string {
  const parts = toPosix(relPath).split('/').filter(Boolean);
  if (parts.length <= 1) return 'root';

  const first = parts[0]!.toLowerCase();
  const second = parts[1]!;

  // Monorepo workspace root: e.g. apps/web/src/... → apps/web
  if (MONOREPO_ROOTS.has(first) && parts.length >= 2) {
    return `${parts[0]}/${second}`;
  }

  // Generic container: e.g. src/modules/auth/... → src/modules/auth
  if (GENERIC_ROOTS.has(first)) {
    if (parts.length >= 4 && ['modules', 'features', 'services', 'domains'].includes(second.toLowerCase())) {
      return `${parts[0]}/${second}/${parts[2]}`;
    }
    if (parts.length >= 3) {
      return `${parts[0]}/${second}`;
    }
    return parts[0]!;
  }

  // Backend/frontend container: e.g. backend/src/modules/auth/...
  if ((first === 'backend' || first === 'frontend' || first === 'server' || first === 'client') && parts.length >= 3) {
    if (GENERIC_ROOTS.has(second.toLowerCase())) {
      if (parts.length >= 4) {
        return `${parts[0]}/${second}/${parts[2]}`;
      }
      return `${parts[0]}/${second}`;
    }
    return `${parts[0]}/${second}`;
  }

  return parts[0]!;
}

// ── Entry-point detection ─────────────────────────────────────────────────

function detectEntryPoints(
  fileNodes: GraphNodeData[],
  symbolsByPath: Map<string, GraphNodeData[]>,
  layerByPath: Map<string, LayerClassification>
): ArchitectureEntryPoint[] {
  const entries: ArchitectureEntryPoint[] = [];

  for (const node of fileNodes) {
    const filePath = toPosix(node.path ?? '');
    if (!filePath) continue;
    const base = filePath.split('/').pop()?.toLowerCase() ?? '';
    const symbols = symbolsByPath.get(filePath) ?? [];
    const layer = layerByPath.get(filePath)?.layer ?? 'core';
    if (layer === 'tests') continue;

    const evidence: string[] = [];
    let kind: ArchitectureEntryPoint['kind'] | null = null;
    let matchedSymbol: string | undefined;
    let score = 0;

    if (/^(server|wsgi|asgi|manage)\.[a-z0-9]+$/.test(base)) {
      kind = 'server_startup';
      score += 0.55;
      evidence.push(`startup filename (${base})`);
    } else if (/^(app|bootstrap)\.[a-z0-9]+$/.test(base)) {
      kind = 'bootstrap';
      score += 0.45;
      evidence.push(`bootstrap filename (${base})`);
    } else if (/^(routes?|router)\.[a-z0-9]+$/.test(base) || base.includes('.routes.')) {
      kind = 'route_registration';
      score += 0.4;
      evidence.push(`route registration file (${base})`);
    } else if (isEntryFile(filePath)) {
      kind = 'app_entry';
      score += 0.35;
      evidence.push(`conventional entry filename (${base})`);
    }

    for (const sym of symbols) {
      const name = sym.name ?? '';
      if (/^(main|startServer|runServer|bootstrap|createApp|initApp|init)$/i.test(name)) {
        matchedSymbol = name;
        score += 0.35;
        evidence.push(`declares ${name}()`);
        kind ??= /^main$/i.test(name) ? 'main_function' : 'initialization';
        break;
      }
      if (/^(registerRoutes|mountRoutes|setupRoutes)$/i.test(name)) {
        matchedSymbol = name;
        score += 0.3;
        evidence.push(`declares ${name}()`);
        kind ??= 'route_registration';
        break;
      }
    }

    if (node.fanIn === 0 && node.fanOut > 0) {
      score += 0.2;
      evidence.push(`top-level caller (fanIn=0, fanOut=${node.fanOut})`);
    }

    if (kind && score >= 0.45) {
      entries.push({
        path: filePath,
        ...(matchedSymbol ? { symbol: matchedSymbol } : {}),
        kind,
        layer,
        confidence: Math.min(0.98, Math.round(score * 100) / 100),
        evidence,
      });
    }
  }

  return entries.sort((a, b) => b.confidence - a.confidence || a.path.localeCompare(b.path));
}

// ── Unexpected layer dependency rules ─────────────────────────────────────

const UNEXPECTED_RULES: Array<{ from: ArchitectureLayer; to: ArchitectureLayer; reason: string }> = [
  { from: 'database', to: 'controllers', reason: 'persistence layer should not depend on controllers' },
  { from: 'database', to: 'api', reason: 'persistence layer should not depend on API/routes' },
  { from: 'database', to: 'frontend', reason: 'persistence layer should not depend on frontend UI' },
  { from: 'utilities', to: 'controllers', reason: 'shared utilities should not depend on controllers' },
  { from: 'utilities', to: 'services', reason: 'utilities should remain lower-level than services' },
  { from: 'utilities', to: 'api', reason: 'utilities should not depend on API/routes' },
  { from: 'config', to: 'controllers', reason: 'configuration should not depend on controllers' },
  { from: 'config', to: 'services', reason: 'configuration should not depend on services' },
  { from: 'shared', to: 'controllers', reason: 'shared contracts should not depend on controllers' },
  { from: 'shared', to: 'api', reason: 'shared contracts should not depend on API/routes' },
  { from: 'middleware', to: 'controllers', reason: 'middleware should not depend on concrete controllers' },
];

function unexpectedReason(from: ArchitectureLayer, to: ArchitectureLayer): string | undefined {
  return UNEXPECTED_RULES.find((r) => r.from === from && r.to === to)?.reason;
}

// ── Pattern detection (evidence-based, never folder names alone) ──────────

function detectPatterns(params: {
  layers: Set<ArchitectureLayer>;
  modules: ArchitectureModule[];
  filePaths: string[];
  layerRels: LayerRelationship[];
  unexpectedCount: number;
  circularCount: number;
}): PatternCandidate[] {
  const { layers, modules, filePaths, layerRels, unexpectedCount, circularCount } = params;
  const candidates: PatternCandidate[] = [];

  const hasLayer = (l: ArchitectureLayer): boolean => layers.has(l);
  const layerFlowExists = (from: ArchitectureLayer, to: ArchitectureLayer): boolean =>
    layerRels.some((r) => r.from === from && r.to === to);

  // 1. Monorepo (multiple workspace packages under apps/* or packages/*)
  const workspaceMods = modules.filter((m) =>
    /^(apps|packages|workspaces|libs)\/[^/]+/i.test(m.path)
  );
  if (workspaceMods.length >= 2) {
    candidates.push({
      pattern: 'monorepo',
      confidence: Math.min(0.95, 0.55 + workspaceMods.length * 0.1),
      evidence: [
        `${workspaceMods.length} distinct workspace modules detected (${workspaceMods
          .slice(0, 4)
          .map((m) => m.path)
          .join(', ')})`,
        ...(hasLayer('shared') ? ['shared module present across workspaces'] : []),
      ],
    });
  }

  // 2. Microservices (multiple independent service roots with separate entrypoints)
  const serviceRoots = modules.filter(
    (m) => /^services\/[^/]+/i.test(m.path) && m.entryPoints.length > 0
  );
  if (serviceRoots.length >= 2) {
    candidates.push({
      pattern: 'microservices',
      confidence: Math.min(0.92, 0.55 + serviceRoots.length * 0.12),
      evidence: [
        `${serviceRoots.length} service modules with independent entry points`,
        ...serviceRoots.slice(0, 3).map((m) => `${m.path} (${m.entryPoints.join(', ')})`),
      ],
    });
  }

  // 3. Component-based frontend
  const uiFiles = filePaths.filter((p) => FRONTEND_EXTS.has(extOf(p)));
  if (hasLayer('frontend') && (uiFiles.length >= 2 || filePaths.length > 0)) {
    const ratio = uiFiles.length / Math.max(1, filePaths.length);
    if (ratio >= 0.35 || (hasLayer('frontend') && !hasLayer('controllers'))) {
      candidates.push({
        pattern: 'component_frontend',
        confidence: Math.min(0.93, Math.round((0.45 + ratio * 0.45) * 100) / 100),
        evidence: [
          `${uiFiles.length}/${filePaths.length} files use UI component extensions`,
          `frontend layer modules: ${modules.filter((m) => m.primaryLayer === 'frontend').length}`,
        ],
      });
    }
  }

  // 4. Layered architecture (requires BOTH layer presence AND directional flow evidence)
  const layeredSignals = [
    hasLayer('api') || hasLayer('controllers'),
    hasLayer('services'),
    hasLayer('database'),
  ].filter(Boolean).length;
  const directionalFlows = [
    layerFlowExists('api', 'controllers'),
    layerFlowExists('controllers', 'services'),
    layerFlowExists('services', 'database'),
    layerFlowExists('api', 'services'),
    layerFlowExists('api', 'database'),
  ].filter(Boolean).length;

  if (layeredSignals >= 2) {
    const penalty = unexpectedCount > 0 ? Math.min(0.15, unexpectedCount * 0.05) : 0;
    const confidence = Math.max(
      0.3,
      Math.min(0.95, 0.35 + layeredSignals * 0.12 + directionalFlows * 0.12 - penalty)
    );
    const evidence = [
      `${layeredSignals}/3 core layers present (api/controllers, services, database)`,
    ];
    if (directionalFlows > 0) {
      evidence.push(`${directionalFlows} downward layer-to-layer dependency flow(s) confirmed in graph`);
    }
    if (unexpectedCount > 0) {
      evidence.push(`${unexpectedCount} unexpected dependency direction(s) reduce confidence`);
    }
    candidates.push({
      pattern: 'layered',
      confidence: Math.round(confidence * 100) / 100,
      evidence,
    });
  }

  // 5. Modular monolith (feature modules with internal layering + shared infra)
  const featureModules = modules.filter((m) => /\/modules\/[^/]+/i.test(m.path));
  if (featureModules.length >= 2) {
    const hasSharedInfra = hasLayer('middleware') || hasLayer('config') || hasLayer('utilities');
    const confidence = Math.min(
      0.92,
      0.45 + Math.min(featureModules.length, 6) * 0.06 + (hasSharedInfra ? 0.12 : 0) - (circularCount > 2 ? 0.1 : 0)
    );
    candidates.push({
      pattern: 'modular_monolith',
      confidence: Math.round(confidence * 100) / 100,
      evidence: [
        `${featureModules.length} cohesive feature modules under modules/*`,
        ...(hasSharedInfra ? ['shared infrastructure layers (config/middleware/utils) present'] : []),
      ],
    });
  }

  // 6. MVC (controllers + models + views/frontend/routes)
  const hasModels = filePaths.some((p) => /(^|\/)(models?|schemas?)(\/|$)|\.model\./i.test(p));
  const hasControllers = hasLayer('controllers');
  const hasViews = filePaths.some((p) => /(^|\/)(views?|templates?|pages?)(\/|$)/i.test(p));
  if (hasControllers && hasModels && (hasViews || hasLayer('api'))) {
    candidates.push({
      pattern: 'mvc',
      confidence: hasViews ? 0.78 : 0.6,
      evidence: [
        'controllers and data models both present',
        hasViews ? 'views/templates directory detected' : 'API/routes act as view/transport boundary',
      ],
    });
  }

  // 7. Clean / Hexagonal hints (only when explicit domain/ports/adapters/use-cases exist)
  const hasDomain = filePaths.some((p) => /(^|\/)(domain|entities|use[-_]?cases?)(\/|$)/i.test(p));
  const hasAdapters = filePaths.some((p) => /(^|\/)(ports?|adapters?|infrastructure|interfaces?)(\/|$)/i.test(p));
  if (hasDomain && hasAdapters) {
    candidates.push({
      pattern: 'hexagonal',
      confidence: unexpectedCount === 0 ? 0.74 : 0.56,
      evidence: [
        'explicit domain/use-case and ports/adapters/infrastructure boundaries detected',
        ...(unexpectedCount === 0 ? ['no unexpected inward-to-outward violations'] : []),
      ],
    });
  } else if (hasDomain && hasLayer('services') && hasLayer('database')) {
    candidates.push({
      pattern: 'clean',
      confidence: 0.62,
      evidence: ['domain/use-case, service, and persistence separation detected'],
    });
  }

  // Fallback for unstructured or minimal repositories
  if (candidates.length === 0) {
    candidates.push({
      pattern: 'unstructured',
      confidence: 0.5,
      evidence: [
        'repository does not strongly match a standard multi-layer or workspace pattern',
        `${modules.length} module(s) across ${filePaths.length} file(s)`,
      ],
    });
  }

  return candidates.sort((a, b) => b.confidence - a.confidence);
}

// ── Main entry point ──────────────────────────────────────────────────────

export function analyzeArchitecture(
  built: BuiltGraph,
  cycles: CycleInfo[] = built.cycles ?? []
): ArchitectureReport {
  const fileNodes = built.nodes.filter((n) => n.kind === 'file' && n.path);
  const symbolNodes = built.nodes.filter(
    (n) => (n.kind === 'class' || n.kind === 'function' || n.kind === 'method') && n.path
  );

  const symbolsByPath = new Map<string, GraphNodeData[]>();
  for (const sym of symbolNodes) {
    const p = toPosix(sym.path!);
    const list = symbolsByPath.get(p) ?? [];
    list.push(sym);
    symbolsByPath.set(p, list);
  }

  // 1. Classify every file
  const layerByPath = new Map<string, LayerClassification>();
  const moduleByPath = new Map<string, string>();
  const filesByModule = new Map<string, GraphNodeData[]>();

  for (const node of fileNodes) {
    const p = toPosix(node.path!);
    layerByPath.set(p, classifyFileLayer(p, symbolsByPath.get(p) ?? []));
    const modId = moduleIdForFile(p);
    moduleByPath.set(p, modId);
    const list = filesByModule.get(modId) ?? [];
    list.push(node);
    filesByModule.set(modId, list);
  }

  // 2. Detect entry points
  const entryPoints = detectEntryPoints(fileNodes, symbolsByPath, layerByPath);
  const entryPaths = new Set(entryPoints.map((e) => e.path));

  // 3. Build module-to-module and layer-to-layer dependency graphs
  const modEdgeWeights = new Map<string, { from: string; to: string; weight: number }>();
  for (const edge of built.edges) {
    if (edge.kind !== 'imports' && edge.kind !== 'calls') continue;
    const fromPath = edge.from.replace(/^(file|sym):/, '').split('#')[0]!;
    const toPath = edge.to.replace(/^(file|sym):/, '').split('#')[0]!;
    const fromMod = moduleByPath.get(toPosix(fromPath));
    const toMod = moduleByPath.get(toPosix(toPath));
    if (!fromMod || !toMod || fromMod === toMod) continue;

    const k = `${fromMod}->${toMod}`;
    const existing = modEdgeWeights.get(k);
    if (existing) existing.weight++;
    else modEdgeWeights.set(k, { from: fromMod, to: toMod, weight: 1 });
  }

  // Track circular module pairs from file-level import cycles
  const circularModPairs = new Set<string>();
  const circularModules = new Set<string>();
  for (const cycle of cycles) {
    const modsInCycle = [...new Set(cycle.path.map((p) => moduleByPath.get(toPosix(p))).filter(Boolean))] as string[];
    if (modsInCycle.length >= 2) {
      for (const m of modsInCycle) circularModules.add(m);
      for (let i = 0; i < modsInCycle.length; i++) {
        const a = modsInCycle[i]!;
        const b = modsInCycle[(i + 1) % modsInCycle.length]!;
        circularModPairs.add(`${a}->${b}`);
        circularModPairs.add(`${b}->${a}`);
      }
    }
  }

  // 4. Assemble module summaries
  const modFanIn = new Map<string, number>();
  const modFanOut = new Map<string, number>();
  for (const rel of modEdgeWeights.values()) {
    modFanOut.set(rel.from, (modFanOut.get(rel.from) ?? 0) + 1);
    modFanIn.set(rel.to, (modFanIn.get(rel.to) ?? 0) + 1);
  }

  const modules: ArchitectureModule[] = [];
  for (const [modId, modFiles] of filesByModule.entries()) {
    const layerCounts = new Map<ArchitectureLayer, number>();
    let loc = 0;
    let symCount = 0;
    const modEntries: string[] = [];
    const filePaths: string[] = [];
    let confidenceSum = 0;

    for (const f of modFiles) {
      const p = toPosix(f.path!);
      filePaths.push(p);
      loc += f.loc ?? 0;
      symCount += symbolsByPath.get(p)?.length ?? 0;
      if (entryPaths.has(p)) modEntries.push(p);
      const cls = layerByPath.get(p)!;
      confidenceSum += cls.confidence;
      layerCounts.set(cls.layer, (layerCounts.get(cls.layer) ?? 0) + 1);
    }

    const sortedLayers = [...layerCounts.entries()].sort((a, b) => b[1] - a[1]);
    const primaryLayer = sortedLayers[0]?.[0] ?? 'core';
    const secondaryLayers = sortedLayers.slice(1).map(([l]) => l);
    const fanIn = modFanIn.get(modId) ?? 0;
    const fanOut = modFanOut.get(modId) ?? 0;
    const instability =
      fanIn + fanOut === 0 ? 0 : Math.round((fanOut / (fanIn + fanOut)) * 100) / 100;

    let role: ModuleRole = 'standard';
    if (modEntries.length > 0 && fanIn <= 1) role = 'entrypoint';
    else if (fanIn === 0 && fanOut === 0) role = 'isolated';
    else if (fanIn >= 3 && fanIn >= fanOut) role = 'hub';
    else if (fanOut >= 3 && fanOut > fanIn) role = 'orchestrator';
    else if (fanOut === 0 && fanIn > 0) role = 'leaf';

    modules.push({
      id: modId,
      name: modId.split('/').pop() ?? modId,
      path: modId,
      primaryLayer,
      secondaryLayers,
      confidence: Math.round((confidenceSum / Math.max(1, modFiles.length)) * 100) / 100,
      role,
      fileCount: modFiles.length,
      symbolCount: symCount,
      loc,
      fanIn,
      fanOut,
      instability,
      files: filePaths.sort(),
      entryPoints: modEntries.sort(),
      evidence: [
        `${modFiles.length} file(s), primary layer '${primaryLayer}' (${sortedLayers[0]?.[1] ?? 0}/${modFiles.length})`,
        `role '${role}' (fanIn=${fanIn}, fanOut=${fanOut})`,
      ],
    });
  }
  modules.sort((a, b) => b.fanIn + b.fanOut - (a.fanIn + a.fanOut) || a.id.localeCompare(b.id));

  const modLayer = new Map(modules.map((m) => [m.id, m.primaryLayer]));

  // 5. Finalize module & layer relationships
  const moduleRelationships: ModuleRelationship[] = [...modEdgeWeights.values()]
    .map((rel) => {
      const fromLayer = modLayer.get(rel.from) ?? 'core';
      const toLayer = modLayer.get(rel.to) ?? 'core';
      const crossLayer = fromLayer !== toLayer;
      const unexpected = crossLayer && Boolean(unexpectedReason(fromLayer, toLayer));
      const isCircular = circularModPairs.has(`${rel.from}->${rel.to}`);
      return {
        from: rel.from,
        to: rel.to,
        fromLayer,
        toLayer,
        weight: rel.weight,
        crossLayer,
        unexpected,
        isCircular,
      };
    })
    .sort((a, b) => b.weight - a.weight || a.from.localeCompare(b.from));

  const layerEdgeMap = new Map<string, LayerRelationship>();
  for (const rel of moduleRelationships) {
    if (rel.fromLayer === rel.toLayer) continue;
    const k = `${rel.fromLayer}->${rel.toLayer}`;
    const existing = layerEdgeMap.get(k);
    if (existing) {
      existing.weight += rel.weight;
    } else {
      const reason = unexpectedReason(rel.fromLayer, rel.toLayer);
      layerEdgeMap.set(k, {
        from: rel.fromLayer,
        to: rel.toLayer,
        weight: rel.weight,
        unexpected: Boolean(reason),
        ...(reason ? { reason } : {}),
      });
    }
  }
  const layerRelationships = [...layerEdgeMap.values()].sort((a, b) => b.weight - a.weight);

  // 6. Layer summaries
  const layerMap = new Map<ArchitectureLayer, ArchitectureLayerSummary>();
  for (const mod of modules) {
    const existing = layerMap.get(mod.primaryLayer) ?? {
      layer: mod.primaryLayer,
      moduleCount: 0,
      fileCount: 0,
      symbolCount: 0,
      loc: 0,
      incomingDependencies: 0,
      outgoingDependencies: 0,
      modules: [],
    };
    existing.moduleCount++;
    existing.fileCount += mod.fileCount;
    existing.symbolCount += mod.symbolCount;
    existing.loc += mod.loc;
    existing.modules.push(mod.id);
    layerMap.set(mod.primaryLayer, existing);
  }
  for (const rel of layerRelationships) {
    const from = layerMap.get(rel.from);
    const to = layerMap.get(rel.to);
    if (from) from.outgoingDependencies += rel.weight;
    if (to) to.incomingDependencies += rel.weight;
  }
  const layers = [...layerMap.values()].sort((a, b) => b.fileCount - a.fileCount);

  // 7. Architectural findings (all evidence-backed)
  const findings: ArchitecturalFinding[] = [];

  for (const rel of layerRelationships.filter((r) => r.unexpected)) {
    const affectedMods = moduleRelationships
      .filter((m) => m.fromLayer === rel.from && m.toLayer === rel.to)
      .flatMap((m) => [m.from, m.to]);
    findings.push({
      code: 'UNEXPECTED_LAYER_DEPENDENCY',
      severity: 'high',
      title: `Unexpected dependency: ${rel.from} → ${rel.to}`,
      message: rel.reason ?? `Layer '${rel.from}' depends on '${rel.to}'`,
      evidence: [`${rel.weight} cross-layer edge(s) from '${rel.from}' to '${rel.to}'`],
      references: {
        modules: [...new Set(affectedMods)],
        files: [],
        symbols: [],
      },
    });
  }

  if (circularModules.size > 0) {
    findings.push({
      code: 'CIRCULAR_ARCHITECTURE',
      severity: cycles.some((c) => c.severity === 'high') ? 'high' : 'medium',
      title: `${cycles.length} circular dependency cycle(s) span multiple modules`,
      message: 'Circular module dependencies reduce independent changeability and increase blast radius.',
      evidence: cycles
        .slice(0, 5)
        .map((c) => `cycle (${c.severity}): ${c.path.join(' → ')}`),
      references: {
        modules: [...circularModules],
        files: [...new Set(cycles.flatMap((c) => c.path))],
        symbols: [],
      },
    });
  }

  const bottlenecks = modules.filter((m) => m.role === 'hub' && m.fanIn >= 4);
  for (const hub of bottlenecks) {
    findings.push({
      code: 'ARCHITECTURAL_BOTTLENECK',
      severity: hub.fanIn >= 6 ? 'high' : 'medium',
      title: `Bottleneck module: ${hub.id}`,
      message: `Module '${hub.id}' has ${hub.fanIn} incoming module dependencies — changes here affect many parts of the codebase.`,
      evidence: [`fanIn=${hub.fanIn}, fanOut=${hub.fanOut}, instability=${hub.instability}`],
      references: {
        modules: [hub.id],
        files: hub.files.slice(0, 5),
        symbols: [],
      },
    });
  }

  const isolatedModules = modules.filter(
    (m) => m.role === 'isolated' && m.primaryLayer !== 'tests' && m.primaryLayer !== 'build_deploy'
  );
  if (isolatedModules.length > 0) {
    findings.push({
      code: 'ISOLATED_MODULES',
      severity: 'low',
      title: `${isolatedModules.length} isolated module(s) detected`,
      message: 'These modules have no detected incoming or outgoing dependencies to other modules.',
      evidence: isolatedModules.slice(0, 5).map((m) => `${m.id} (${m.fileCount} file(s))`),
      references: {
        modules: isolatedModules.map((m) => m.id),
        files: isolatedModules.flatMap((m) => m.files).slice(0, 10),
        symbols: [],
      },
    });
  }

  const highCoupling = modules.filter((m) => m.fanIn + m.fanOut >= 6);
  for (const mod of highCoupling) {
    if (bottlenecks.includes(mod)) continue;
    findings.push({
      code: 'HIGH_MODULE_COUPLING',
      severity: 'medium',
      title: `Highly coupled module: ${mod.id}`,
      message: `Module '${mod.id}' participates in ${mod.fanIn + mod.fanOut} inter-module dependency edges.`,
      evidence: [`fanIn=${mod.fanIn}, fanOut=${mod.fanOut}, instability=${mod.instability}`],
      references: {
        modules: [mod.id],
        files: mod.files.slice(0, 5),
        symbols: [],
      },
    });
  }

  // 8. Pattern classification
  const circularRelCount = moduleRelationships.filter((r) => r.isCircular).length;
  const unexpectedCount = layerRelationships.filter((r) => r.unexpected).length;
  const patterns = detectPatterns({
    layers: new Set(layers.map((l) => l.layer)),
    modules,
    filePaths: fileNodes.map((f) => toPosix(f.path!)),
    layerRels: layerRelationships,
    unexpectedCount,
    circularCount: circularRelCount,
  });

  // 9. Metrics
  const crossLayerCount = moduleRelationships.filter((r) => r.crossLayer).length;
  const crossLayerRatio =
    moduleRelationships.length === 0
      ? 0
      : Math.round((crossLayerCount / moduleRelationships.length) * 100) / 100;
  const modularityPenalty =
    circularRelCount * 6 + unexpectedCount * 10 + bottlenecks.length * 4;
  const modularityScore = Math.max(5, Math.min(100, 100 - modularityPenalty));

  const metrics: ArchitectureMetrics = {
    layerCount: layers.length,
    moduleCount: modules.length,
    fileCount: fileNodes.length,
    symbolCount: symbolNodes.length,
    entryPointCount: entryPoints.length,
    moduleRelationshipCount: moduleRelationships.length,
    layerRelationshipCount: layerRelationships.length,
    crossLayerRatio,
    circularRelationshipCount: circularRelCount,
    unexpectedDependencyCount: unexpectedCount,
    isolatedModuleCount: isolatedModules.length,
    bottleneckCount: bottlenecks.length,
    highCouplingModuleCount: highCoupling.length,
    modularityScore,
  };

  // 10. Compact component inventory (files + top exported symbols)
  const components: ArchitectureComponent[] = fileNodes.map((f) => {
    const p = toPosix(f.path!);
    return {
      key: f.key,
      path: p,
      name: p.split('/').pop() ?? p,
      kind: 'file',
      layer: layerByPath.get(p)?.layer ?? 'core',
      loc: f.loc ?? 0,
      fanIn: f.fanIn,
      fanOut: f.fanOut,
      exported: Boolean(f.exported),
    };
  });

  return {
    version: 1,
    primaryPattern: patterns[0]?.pattern ?? 'unstructured',
    patternConfidence: patterns[0]?.confidence ?? 0.5,
    patterns,
    layers,
    modules,
    entryPoints,
    relationships: {
      modules: moduleRelationships,
      layers: layerRelationships,
    },
    findings,
    metrics,
    components,
  };
}
