import { BuiltGraph, CycleInfo, GraphEdgeData, GraphNodeData } from './graphBuilder';
import {
  ArchitectureLayer,
  classifyFileLayer,
  moduleIdForFile,
} from './architecture';
import { toPosix } from './ignore';

/**
 * Change Impact Simulator (Phase 3) — deterministic static blast-radius estimator.
 *
 * Does NOT simulate runtime execution. Uses the existing `BuiltGraph` and
 * Architectural X-Ray layer classification to estimate what *could* be affected
 * by a hypothetical change, explicitly separating `confirmed` structural edges
 * (`imports`, `defines`) from `inferred` best-effort edges (`calls`, `extends`).
 */

export const CHANGE_TYPES = [
  'modify_signature',
  'remove_method',
  'rename_symbol',
  'change_module_interface',
  'remove_import',
  'change_class_implementation',
] as const;

export type ChangeType = (typeof CHANGE_TYPES)[number];

export type TargetScope = 'file' | 'symbol' | 'class' | 'module';
export type EdgeCertainty = 'confirmed' | 'inferred';
export type RiskCategory = 'low' | 'medium' | 'high' | 'critical';

export interface ImpactSimulationInput {
  target: string; // node key (`file:...`, `sym:...`), file path, or module id
  changeType: ChangeType;
  scope?: TargetScope;
  maxDepth?: number; // 1–8 (default 5)
}

export interface AffectedItem {
  key: string;
  path: string | null;
  name: string | null;
  kind: string;
  layer: ArchitectureLayer;
  module: string | null;
  depth: number;
  direct: boolean;
  certainty: EdgeCertainty;
  edgeKinds: Array<GraphEdgeData['kind']>;
}

export interface DependencyPathStep {
  from: string;
  to: string;
  kind: GraphEdgeData['kind'];
  certainty: EdgeCertainty;
}

export interface DependencyPath {
  target: string;
  depth: number;
  certainty: EdgeCertainty;
  steps: DependencyPathStep[];
}

export interface UncertainRelationship {
  from: string;
  to: string;
  kind: GraphEdgeData['kind'];
  reason: string;
}

export interface ImpactSimulationResult {
  disclaimer: string;
  target: {
    input: string;
    resolvedKeys: string[];
    scope: TargetScope;
    primaryPath: string | null;
    layer: ArchitectureLayer;
    module: string | null;
    fanIn: number;
    fanOut: number;
    inCycle: boolean;
  };
  changeType: ChangeType;
  risk: {
    score: number; // 0–100 (impact blast radius, NOT failure probability)
    category: RiskCategory;
    parsingConfidence: number; // 0–1
    reasons: string[];
  };
  summary: {
    directDependents: number;
    transitiveDependents: number;
    directDependencies: number;
    transitiveDependencies: number;
    affectedFileCount: number;
    affectedSymbolCount: number;
    affectedLayerCount: number;
    confirmedCount: number;
    inferredCount: number;
    maxDepth: number;
  };
  directDependents: AffectedItem[];
  transitiveDependents: AffectedItem[];
  directDependencies: AffectedItem[];
  transitiveDependencies: AffectedItem[];
  relationships: {
    callers: string[];
    callees: string[];
    subclasses: string[];
    superclasses: string[];
    importedBy: string[];
    imports: string[];
  };
  affectedFiles: string[];
  affectedSymbols: string[];
  affectedModules: string[];
  affectedLayers: ArchitectureLayer[];
  dependencyPaths: DependencyPath[];
  uncertainRelationships: UncertainRelationship[];
  suggestedVerificationSteps: string[];
  recommendedTests: string[];
}

const CHANGE_WEIGHT: Record<ChangeType, number> = {
  modify_signature: 18,
  remove_method: 22,
  rename_symbol: 20,
  change_module_interface: 24,
  remove_import: 10,
  change_class_implementation: 12,
};

const CRITICAL_LAYERS = new Set<ArchitectureLayer>([
  'database',
  'auth',
  'middleware',
  'config',
  'shared',
  'services',
]);

function edgeCertainty(kind: GraphEdgeData['kind']): EdgeCertainty {
  return kind === 'imports' || kind === 'defines' ? 'confirmed' : 'inferred';
}

function keyToPath(key: string): string | null {
  if (key.startsWith('file:')) return toPosix(key.slice(5));
  if (key.startsWith('sym:')) {
    const rest = key.slice(4);
    const hash = rest.indexOf('#');
    return toPosix(hash >= 0 ? rest.slice(0, hash) : rest);
  }
  return null;
}

function resolveTargets(
  built: BuiltGraph,
  rawTarget: string,
  explicitScope?: TargetScope
): { keys: string[]; scope: TargetScope; primaryPath: string | null } {
  const nodesByKey = new Map(built.nodes.map((n) => [n.key, n]));
  const normalized = rawTarget.trim();

  // Exact node key match
  if (nodesByKey.has(normalized)) {
    const node = nodesByKey.get(normalized)!;
    const scope: TargetScope =
      explicitScope ??
      (node.kind === 'class'
        ? 'class'
        : node.kind === 'function' || node.kind === 'method'
          ? 'symbol'
          : 'file');
    return {
      keys: [node.key],
      scope,
      primaryPath: node.path ? toPosix(node.path) : keyToPath(node.key),
    };
  }

  // Plain file path match (`src/app.ts` → `file:src/app.ts`)
  const posix = toPosix(normalized).replace(/^\/+/, '');
  const fKey = `file:${posix}`;
  if (nodesByKey.has(fKey)) {
    return { keys: [fKey], scope: explicitScope ?? 'file', primaryPath: posix };
  }

  // Module id match (all files inside that module)
  const moduleFiles = built.nodes.filter(
    (n) => n.kind === 'file' && n.path && moduleIdForFile(n.path) === posix
  );
  if (moduleFiles.length > 0) {
    return {
      keys: moduleFiles.map((n) => n.key),
      scope: explicitScope ?? 'module',
      primaryPath: moduleFiles[0]!.path ? toPosix(moduleFiles[0]!.path!) : null,
    };
  }

  // Fallback: unresolved target (return empty resolved set with explicit uncertainty)
  return {
    keys: [],
    scope: explicitScope ?? (normalized.startsWith('sym:') ? 'symbol' : 'file'),
    primaryPath: keyToPath(normalized) ?? posix,
  };
}

interface TraversalNode {
  key: string;
  depth: number;
  certainty: EdgeCertainty;
  edgeKinds: Set<GraphEdgeData['kind']>;
  steps: DependencyPathStep[];
}

function bfs(
  startKeys: string[],
  adj: Map<string, Array<{ to: string; kind: GraphEdgeData['kind'] }>>,
  maxDepth: number
): Map<string, TraversalNode> {
  const visited = new Map<string, TraversalNode>();
  const queue: TraversalNode[] = [];

  for (const key of startKeys) {
    const start: TraversalNode = {
      key,
      depth: 0,
      certainty: 'confirmed',
      edgeKinds: new Set(),
      steps: [],
    };
    visited.set(key, start);
    queue.push(start);
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.depth >= maxDepth) continue;

    for (const edge of adj.get(current.key) ?? []) {
      const nextCertainty: EdgeCertainty =
        current.certainty === 'inferred' || edgeCertainty(edge.kind) === 'inferred'
          ? 'inferred'
          : 'confirmed';
      const existing = visited.get(edge.to);
      if (existing) {
        existing.edgeKinds.add(edge.kind);
        continue;
      }
      const nextStep: DependencyPathStep = {
        from: current.key,
        to: edge.to,
        kind: edge.kind,
        certainty: edgeCertainty(edge.kind),
      };
      const node: TraversalNode = {
        key: edge.to,
        depth: current.depth + 1,
        certainty: nextCertainty,
        edgeKinds: new Set([edge.kind]),
        steps: [...current.steps, nextStep],
      };
      visited.set(edge.to, node);
      queue.push(node);
    }
  }

  for (const k of startKeys) visited.delete(k);
  return visited;
}

export function simulateChangeImpact(
  built: BuiltGraph,
  cycles: CycleInfo[],
  input: ImpactSimulationInput
): ImpactSimulationResult {
  const maxDepth = Math.min(Math.max(input.maxDepth ?? 5, 1), 8);
  const nodesByKey = new Map<string, GraphNodeData>(built.nodes.map((n) => [n.key, n]));

  // Precompute symbols by file for layer classification
  const symbolsByPath = new Map<string, GraphNodeData[]>();
  for (const node of built.nodes) {
    if ((node.kind === 'class' || node.kind === 'function' || node.kind === 'method') && node.path) {
      const p = toPosix(node.path);
      const list = symbolsByPath.get(p) ?? [];
      list.push(node);
      symbolsByPath.set(p, list);
    }
  }

  const layerForPath = (p: string | null): ArchitectureLayer => {
    if (!p) return 'core';
    return classifyFileLayer(p, symbolsByPath.get(p) ?? []).layer;
  };

  // Build forward & reverse adjacency lists across all edge kinds
  const forward = new Map<string, Array<{ to: string; kind: GraphEdgeData['kind'] }>>();
  const reverse = new Map<string, Array<{ to: string; kind: GraphEdgeData['kind'] }>>();

  for (const edge of built.edges) {
    if (!edge.from || !edge.to || edge.from === edge.to) continue;
    const fList = forward.get(edge.from) ?? [];
    fList.push({ to: edge.to, kind: edge.kind });
    forward.set(edge.from, fList);

    const rList = reverse.get(edge.to) ?? [];
    rList.push({ to: edge.from, kind: edge.kind });
    reverse.set(edge.to, rList);
  }

  const resolved = resolveTargets(built, input.target, input.scope);
  const targetSet = new Set(resolved.keys);
  const targetLayer = layerForPath(resolved.primaryPath);
  const targetModule = resolved.primaryPath ? moduleIdForFile(resolved.primaryPath) : null;

  // Include owning file's edges when simulating a file, or symbol's edges + defines owner
  const depTraversal = bfs(resolved.keys, reverse, maxDepth);
  const reliesTraversal = bfs(resolved.keys, forward, maxDepth);

  // Direct relationship slices
  const callers = new Set<string>();
  const callees = new Set<string>();
  const subclasses = new Set<string>();
  const superclasses = new Set<string>();
  const importedBy = new Set<string>();
  const imports = new Set<string>();
  const uncertainRelationships: UncertainRelationship[] = [];

  for (const key of resolved.keys) {
    for (const e of reverse.get(key) ?? []) {
      if (e.kind === 'calls') callers.add(e.to);
      if (e.kind === 'extends') subclasses.add(e.to);
      if (e.kind === 'imports') importedBy.add(e.to);
    }
    for (const e of forward.get(key) ?? []) {
      if (e.kind === 'calls') callees.add(e.to);
      if (e.kind === 'extends') superclasses.add(e.to);
      if (e.kind === 'imports') imports.add(e.to);
    }
  }

  const toAffected = (t: TraversalNode): AffectedItem => {
    const node = nodesByKey.get(t.key);
    const p = node?.path ? toPosix(node.path) : keyToPath(t.key);
    return {
      key: t.key,
      path: p,
      name: node?.name ?? null,
      kind: node?.kind ?? (t.key.startsWith('sym:') ? 'symbol' : 'file'),
      layer: layerForPath(p),
      module: p ? moduleIdForFile(p) : null,
      depth: t.depth,
      direct: t.depth === 1,
      certainty: t.certainty,
      edgeKinds: [...t.edgeKinds],
    };
  };

  const allDependents = [...depTraversal.values()]
    .map(toAffected)
    .sort((a, b) => a.depth - b.depth || a.key.localeCompare(b.key));
  const allDependencies = [...reliesTraversal.values()]
    .map(toAffected)
    .sort((a, b) => a.depth - b.depth || a.key.localeCompare(b.key));

  const directDependents = allDependents.filter((i) => i.direct);
  const transitiveDependents = allDependents.filter((i) => !i.direct);
  const directDependencies = allDependencies.filter((i) => i.direct);
  const transitiveDependencies = allDependencies.filter((i) => !i.direct);

  // Collect uncertainty signals
  if (resolved.keys.length === 0) {
    uncertainRelationships.push({
      from: input.target,
      to: input.target,
      kind: 'defines',
      reason: 'Target component could not be resolved in the persisted analysis graph (possibly excluded, unsupported language, or stale key)',
    });
  }

  for (const t of depTraversal.values()) {
    for (const step of t.steps) {
      if (step.certainty === 'inferred' && uncertainRelationships.length < 25) {
        uncertainRelationships.push({
          from: step.from,
          to: step.to,
          kind: step.kind,
          reason:
            step.kind === 'calls'
              ? 'Call edge is statically inferred by identifier matching (may include over-approximations or miss dynamic dispatch)'
              : 'Inheritance edge is resolved best-effort by class name',
        });
      }
    }
  }

  // Affected files, symbols, modules, layers
  const affectedFiles = [
    ...new Set(allDependents.map((i) => i.path).filter((p): p is string => Boolean(p))),
  ].sort();
  const affectedSymbols = [
    ...new Set(
      allDependents
        .filter((i) => i.key.startsWith('sym:'))
        .map((i) => i.key)
    ),
  ].sort();
  const affectedModules = [
    ...new Set(allDependents.map((i) => i.module).filter((m): m is string => Boolean(m))),
  ].sort();
  const affectedLayers = [...new Set(allDependents.map((i) => i.layer))].sort();

  const cycleFiles = new Set(cycles.flatMap((c) => c.path.map(toPosix)));
  const inCycle =
    (resolved.primaryPath !== null && cycleFiles.has(resolved.primaryPath)) ||
    resolved.keys.some((k) => {
      const p = keyToPath(k);
      return p !== null && cycleFiles.has(p);
    });

  const confirmedCount = allDependents.filter((i) => i.certainty === 'confirmed').length;
  const inferredCount = allDependents.filter((i) => i.certainty === 'inferred').length;
  const observedMaxDepth = allDependents.reduce((m, i) => Math.max(m, i.depth), 0);

  // Dependency paths (top 15 deepest/most direct representative paths)
  const dependencyPaths: DependencyPath[] = [...depTraversal.values()]
    .filter((t) => t.steps.length > 0)
    .sort((a, b) => b.depth - a.depth || a.key.localeCompare(b.key))
    .slice(0, 15)
    .map((t) => ({
      target: t.key,
      depth: t.depth,
      certainty: t.certainty,
      steps: t.steps,
    }));

  // Fan-in / fan-out across target keys
  const directFanIn = new Set(
    resolved.keys.flatMap((k) => (reverse.get(k) ?? []).map((e) => e.to))
  ).size;
  const directFanOut = new Set(
    resolved.keys.flatMap((k) => (forward.get(k) ?? []).map((e) => e.to))
  ).size;

  // Explainable risk scoring (impact blast radius, NOT failure probability)
  const reasons: string[] = [];
  let score = CHANGE_WEIGHT[input.changeType];
  reasons.push(`Change type '${input.changeType}' baseline impact weight (+${CHANGE_WEIGHT[input.changeType]})`);

  const countPoints = Math.min(30, allDependents.length * 4);
  if (countPoints > 0) {
    score += countPoints;
    reasons.push(`${allDependents.length} dependent component(s) potentially affected (+${countPoints})`);
  }

  const depthPoints = Math.min(16, observedMaxDepth * 4);
  if (depthPoints > 0) {
    score += depthPoints;
    reasons.push(`Transitive dependency depth reaches ${observedMaxDepth} (+${depthPoints})`);
  }

  const fanPoints = Math.min(14, directFanIn * 2);
  if (fanPoints > 0) {
    score += fanPoints;
    reasons.push(`Direct fan-in of ${directFanIn} (+${fanPoints})`);
  }

  if (CRITICAL_LAYERS.has(targetLayer)) {
    score += 10;
    reasons.push(`Target belongs to core architectural layer '${targetLayer}' (+10)`);
  }

  if (inCycle) {
    score += 10;
    reasons.push('Target participates in a circular dependency cycle (+10)');
  }

  if (resolved.keys.length === 0) {
    score = Math.min(score, 25);
    reasons.push('Target was unresolved in graph — risk score capped due to insufficient evidence');
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const riskCategory: RiskCategory =
    score >= 75 ? 'critical' : score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low';

  const parsingConfidence =
    resolved.keys.length === 0
      ? 0.1
      : allDependents.length === 0
        ? 0.85
        : Math.round(
            Math.max(0.35, 0.95 - (inferredCount / Math.max(1, allDependents.length)) * 0.4) * 100
          ) / 100;

  // Verification & test recommendations
  const suggestedVerificationSteps: string[] = [];
  if (directDependents.length > 0) {
    suggestedVerificationSteps.push(
      `Inspect all ${directDependents.length} direct dependent(s) for contract/type compatibility.`
    );
  }
  if (input.changeType === 'modify_signature' || input.changeType === 'rename_symbol') {
    suggestedVerificationSteps.push(
      'Run TypeScript/compiler typecheck and search for dynamic/string-based references.'
    );
  }
  if (subclasses.size > 0) {
    suggestedVerificationSteps.push(
      `Verify ${subclasses.size} subclass(es) extending this component.`
    );
  }
  if (inCycle) {
    suggestedVerificationSteps.push(
      'Review circular dependency participants to ensure the change does not cause initialization order issues.'
    );
  }
  if (uncertainRelationships.length > 0) {
    suggestedVerificationSteps.push(
      `Manually verify ${uncertainRelationships.length} inferred/uncertain relationship(s).`
    );
  }
  if (suggestedVerificationSteps.length === 0) {
    suggestedVerificationSteps.push(
      'Run unit tests covering the target file/module and confirm no external callers rely on it.'
    );
  }

  const recommendedTests = [
    ...new Set([
      ...affectedFiles.slice(0, 6).map((f) => `Regression tests covering ${f}`),
      ...(resolved.primaryPath ? [`Unit tests directly exercising ${resolved.primaryPath}`] : []),
      ...(affectedLayers.length > 1
        ? [`Integration tests spanning layers: ${affectedLayers.join(', ')}`]
        : []),
    ]),
  ];

  // Filter out self-refs from relationship lists
  const cleanSet = (s: Set<string>): string[] =>
    [...s].filter((k) => !targetSet.has(k)).sort();

  return {
    disclaimer:
      'Static change-impact estimate only. Impact risk reflects potential blast radius from dependency structure — it is not a probability of failure and does not simulate runtime execution.',
    target: {
      input: input.target,
      resolvedKeys: resolved.keys,
      scope: resolved.scope,
      primaryPath: resolved.primaryPath,
      layer: targetLayer,
      module: targetModule,
      fanIn: directFanIn,
      fanOut: directFanOut,
      inCycle,
    },
    changeType: input.changeType,
    risk: {
      score,
      category: riskCategory,
      parsingConfidence,
      reasons,
    },
    summary: {
      directDependents: directDependents.length,
      transitiveDependents: transitiveDependents.length,
      directDependencies: directDependencies.length,
      transitiveDependencies: transitiveDependencies.length,
      affectedFileCount: affectedFiles.length,
      affectedSymbolCount: affectedSymbols.length,
      affectedLayerCount: affectedLayers.length,
      confirmedCount,
      inferredCount,
      maxDepth: observedMaxDepth,
    },
    directDependents,
    transitiveDependents,
    directDependencies,
    transitiveDependencies,
    relationships: {
      callers: cleanSet(callers),
      callees: cleanSet(callees),
      subclasses: cleanSet(subclasses),
      superclasses: cleanSet(superclasses),
      importedBy: cleanSet(importedBy),
      imports: cleanSet(imports),
    },
    affectedFiles,
    affectedSymbols,
    affectedModules,
    affectedLayers,
    dependencyPaths,
    uncertainRelationships,
    suggestedVerificationSteps,
    recommendedTests,
  };
}
