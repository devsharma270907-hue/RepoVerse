import { BuiltGraph, CycleInfo, GraphNodeData } from './graphBuilder';
import type { ArchitectureReport } from './architecture';
import {
  compareDebtReports,
  DebtComparison,
  TechnicalDebtReport,
} from './technicalDebt';
import type { LanguageCount } from '../../modules/analyses/analysis.model';
import { toPosix } from './ignore';

/**
 * Repository Evolution Engine (Phase 6).
 *
 * Compares two recorded repository analyses across files, symbols, dependency
 * edges, architecture, cycles, health, languages, and technical debt.
 * Historical timelines are built strictly from actually recorded analyses —
 * never interpolating or inventing unrecorded commits.
 */

export interface SymbolChange {
  key: string;
  path: string | null;
  name: string | null;
  kind: string;
  complexityDelta?: number;
  paramCountDelta?: number;
}

export interface ArchitectureEvolution {
  basePattern: string;
  headPattern: string;
  patternChanged: boolean;
  newModules: string[];
  removedModules: string[];
  newEntryPoints: string[];
  removedEntryPoints: string[];
  modularityDelta: number;
  couplingDelta: number;
  layerCountDelta: number;
  unexpectedDependencyDelta: number;
  layerChanges: Array<{ layer: string; fileDelta: number }>;
}

export interface VersionComparisonReport {
  base: {
    analysisId: string;
    commitSha: string | null;
    healthScore: number;
    debtScore: number;
    fileCount: number;
    symbolCount: number;
    edgeCount: number;
    cycleCount: number;
  };
  head: {
    analysisId: string;
    commitSha: string | null;
    healthScore: number;
    debtScore: number;
    fileCount: number;
    symbolCount: number;
    edgeCount: number;
    cycleCount: number;
  };
  files: {
    added: string[];
    removed: string[];
    modified: Array<{ path: string; locDelta: number; fanInDelta: number; fanOutDelta: number }>;
  };
  symbols: {
    added: SymbolChange[];
    removed: SymbolChange[];
    modified: SymbolChange[];
  };
  dependencies: {
    addedEdges: Array<{ from: string; to: string; kind: string }>;
    removedEdges: Array<{ from: string; to: string; kind: string }>;
    growthDelta: number;
  };
  cycles: {
    newCycles: CycleInfo[];
    resolvedCycles: CycleInfo[];
    persistentCount: number;
  };
  architecture: ArchitectureEvolution;
  health: {
    scoreDelta: number;
    debtScoreDelta: number;
    languageDeltas: Array<{ ext: string; delta: number }>;
  };
  debt: DebtComparison;
}

function cycleSignature(c: CycleInfo): string {
  return [...c.path].map(toPosix).sort().join('|');
}

function edgeSignature(e: { from: string; to: string; kind: string }): string {
  return `${e.kind}:${e.from}->${e.to}`;
}

export function compareRepositoryVersions(params: {
  baseId: string;
  baseSha?: string;
  baseGraph: BuiltGraph;
  baseCycles: CycleInfo[];
  baseArch: ArchitectureReport;
  baseDebt: TechnicalDebtReport;
  baseLanguages?: LanguageCount[];
  headId: string;
  headSha?: string;
  headGraph: BuiltGraph;
  headCycles: CycleInfo[];
  headArch: ArchitectureReport;
  headDebt: TechnicalDebtReport;
  headLanguages?: LanguageCount[];
}): VersionComparisonReport {
  const {
    baseId,
    baseSha,
    baseGraph,
    baseCycles,
    baseArch,
    baseDebt,
    baseLanguages = [],
    headId,
    headSha,
    headGraph,
    headCycles,
    headArch,
    headDebt,
    headLanguages = [],
  } = params;

  // ── Files ───────────────────────────────────────────────────────────────
  const baseFiles = new Map<string, GraphNodeData>(
    baseGraph.nodes.filter((n) => n.kind === 'file' && n.path).map((n) => [toPosix(n.path!), n])
  );
  const headFiles = new Map<string, GraphNodeData>(
    headGraph.nodes.filter((n) => n.kind === 'file' && n.path).map((n) => [toPosix(n.path!), n])
  );

  const addedFiles: string[] = [];
  const removedFiles: string[] = [];
  const modifiedFiles: VersionComparisonReport['files']['modified'] = [];

  for (const [path, h] of headFiles.entries()) {
    const b = baseFiles.get(path);
    if (!b) {
      addedFiles.push(path);
    } else {
      const locDelta = (h.loc ?? 0) - (b.loc ?? 0);
      const fanInDelta = h.fanIn - b.fanIn;
      const fanOutDelta = h.fanOut - b.fanOut;
      if (locDelta !== 0 || fanInDelta !== 0 || fanOutDelta !== 0) {
        modifiedFiles.push({ path, locDelta, fanInDelta, fanOutDelta });
      }
    }
  }
  for (const path of baseFiles.keys()) {
    if (!headFiles.has(path)) removedFiles.push(path);
  }

  // ── Symbols ─────────────────────────────────────────────────────────────
  const isSym = (n: GraphNodeData): boolean =>
    n.kind === 'class' || n.kind === 'function' || n.kind === 'method';
  const baseSyms = new Map(baseGraph.nodes.filter(isSym).map((n) => [n.key, n]));
  const headSyms = new Map(headGraph.nodes.filter(isSym).map((n) => [n.key, n]));

  const addedSymbols: SymbolChange[] = [];
  const removedSymbols: SymbolChange[] = [];
  const modifiedSymbols: SymbolChange[] = [];

  for (const [key, h] of headSyms.entries()) {
    const b = baseSyms.get(key);
    if (!b) {
      addedSymbols.push({
        key,
        path: h.path ?? null,
        name: h.name ?? null,
        kind: h.kind,
      });
    } else {
      const complexityDelta = (h.complexity ?? 0) - (b.complexity ?? 0);
      const paramCountDelta = (h.paramCount ?? 0) - (b.paramCount ?? 0);
      const spanB = (b.endLine ?? b.loc ?? 0) - (b.loc ?? 0);
      const spanH = (h.endLine ?? h.loc ?? 0) - (h.loc ?? 0);
      if (complexityDelta !== 0 || paramCountDelta !== 0 || spanB !== spanH) {
        modifiedSymbols.push({
          key,
          path: h.path ?? null,
          name: h.name ?? null,
          kind: h.kind,
          complexityDelta,
          paramCountDelta,
        });
      }
    }
  }
  for (const [key, b] of baseSyms.entries()) {
    if (!headSyms.has(key)) {
      removedSymbols.push({
        key,
        path: b.path ?? null,
        name: b.name ?? null,
        kind: b.kind,
      });
    }
  }

  // ── Dependency edges ────────────────────────────────────────────────────
  const baseEdges = new Map(baseGraph.edges.map((e) => [edgeSignature(e), e]));
  const headEdges = new Map(headGraph.edges.map((e) => [edgeSignature(e), e]));

  const addedEdges: VersionComparisonReport['dependencies']['addedEdges'] = [];
  const removedEdges: VersionComparisonReport['dependencies']['removedEdges'] = [];
  for (const [sig, e] of headEdges.entries()) {
    if (!baseEdges.has(sig)) addedEdges.push({ from: e.from, to: e.to, kind: e.kind });
  }
  for (const [sig, e] of baseEdges.entries()) {
    if (!headEdges.has(sig)) removedEdges.push({ from: e.from, to: e.to, kind: e.kind });
  }

  // ── Cycles ──────────────────────────────────────────────────────────────
  const baseCycleMap = new Map(baseCycles.map((c) => [cycleSignature(c), c]));
  const headCycleMap = new Map(headCycles.map((c) => [cycleSignature(c), c]));
  const newCycles = [...headCycleMap.entries()]
    .filter(([sig]) => !baseCycleMap.has(sig))
    .map(([, c]) => c);
  const resolvedCycles = [...baseCycleMap.entries()]
    .filter(([sig]) => !headCycleMap.has(sig))
    .map(([, c]) => c);
  const persistentCount = [...headCycleMap.keys()].filter((sig) => baseCycleMap.has(sig)).length;

  // ── Architecture evolution ──────────────────────────────────────────────
  const baseModIds = new Set(baseArch.modules.map((m) => m.id));
  const headModIds = new Set(headArch.modules.map((m) => m.id));
  const baseEntries = new Set(baseArch.entryPoints.map((e) => e.path));
  const headEntries = new Set(headArch.entryPoints.map((e) => e.path));

  const baseLayerCounts = new Map(baseArch.layers.map((l) => [l.layer, l.fileCount]));
  const headLayerCounts = new Map(headArch.layers.map((l) => [l.layer, l.fileCount]));
  const allLayers = new Set([...baseLayerCounts.keys(), ...headLayerCounts.keys()]);
  const layerChanges = [...allLayers]
    .map((layer) => ({
      layer,
      fileDelta: (headLayerCounts.get(layer) ?? 0) - (baseLayerCounts.get(layer) ?? 0),
    }))
    .filter((x) => x.fileDelta !== 0)
    .sort((a, b) => Math.abs(b.fileDelta) - Math.abs(a.fileDelta));

  const architecture: ArchitectureEvolution = {
    basePattern: baseArch.primaryPattern,
    headPattern: headArch.primaryPattern,
    patternChanged: baseArch.primaryPattern !== headArch.primaryPattern,
    newModules: [...headModIds].filter((id) => !baseModIds.has(id)).sort(),
    removedModules: [...baseModIds].filter((id) => !headModIds.has(id)).sort(),
    newEntryPoints: [...headEntries].filter((p) => !baseEntries.has(p)).sort(),
    removedEntryPoints: [...baseEntries].filter((p) => !headEntries.has(p)).sort(),
    modularityDelta: headArch.metrics.modularityScore - baseArch.metrics.modularityScore,
    couplingDelta: headArch.metrics.moduleRelationshipCount - baseArch.metrics.moduleRelationshipCount,
    layerCountDelta: headArch.metrics.layerCount - baseArch.metrics.layerCount,
    unexpectedDependencyDelta:
      headArch.metrics.unexpectedDependencyCount - baseArch.metrics.unexpectedDependencyCount,
    layerChanges,
  };

  // ── Languages ───────────────────────────────────────────────────────────
  const baseLangMap = new Map(baseLanguages.map((l) => [l.ext, l.count]));
  const headLangMap = new Map(headLanguages.map((l) => [l.ext, l.count]));
  const allExts = new Set([...baseLangMap.keys(), ...headLangMap.keys()]);
  const languageDeltas = [...allExts]
    .map((ext) => ({ ext, delta: (headLangMap.get(ext) ?? 0) - (baseLangMap.get(ext) ?? 0) }))
    .filter((l) => l.delta !== 0);

  // ── Technical debt diff ─────────────────────────────────────────────────
  const debt = compareDebtReports(baseId, baseDebt, headId, headDebt);

  return {
    base: {
      analysisId: baseId,
      commitSha: baseSha ?? null,
      healthScore: baseDebt.repoHealthScore,
      debtScore: baseDebt.totalDebtScore,
      fileCount: baseFiles.size,
      symbolCount: baseSyms.size,
      edgeCount: baseEdges.size,
      cycleCount: baseCycles.length,
    },
    head: {
      analysisId: headId,
      commitSha: headSha ?? null,
      healthScore: headDebt.repoHealthScore,
      debtScore: headDebt.totalDebtScore,
      fileCount: headFiles.size,
      symbolCount: headSyms.size,
      edgeCount: headEdges.size,
      cycleCount: headCycles.length,
    },
    files: {
      added: addedFiles.sort(),
      removed: removedFiles.sort(),
      modified: modifiedFiles.sort((a, b) => a.path.localeCompare(b.path)),
    },
    symbols: {
      added: addedSymbols.sort((a, b) => a.key.localeCompare(b.key)),
      removed: removedSymbols.sort((a, b) => a.key.localeCompare(b.key)),
      modified: modifiedSymbols.sort((a, b) => a.key.localeCompare(b.key)),
    },
    dependencies: {
      addedEdges: addedEdges.slice(0, 100),
      removedEdges: removedEdges.slice(0, 100),
      growthDelta: headEdges.size - baseEdges.size,
    },
    cycles: {
      newCycles,
      resolvedCycles,
      persistentCount,
    },
    architecture,
    health: {
      scoreDelta: headDebt.repoHealthScore - baseDebt.repoHealthScore,
      debtScoreDelta: headDebt.totalDebtScore - baseDebt.totalDebtScore,
      languageDeltas,
    },
    debt,
  };
}
