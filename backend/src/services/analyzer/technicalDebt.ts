import crypto from 'crypto';
import { BuiltGraph, CycleInfo, GraphNodeData } from './graphBuilder';
import { scoreFiles, repoHealthScore } from './health';
import {
  analyzeArchitecture,
  ArchitectureLayer,
  ArchitectureReport,
  classifyFileLayer,
} from './architecture';
import { toPosix } from './ignore';

/**
 * Technical Debt Radar (Phase 5) — explainable debt detection & prioritization.
 *
 * Extends the existing Code Health Score without replacing it. Every finding
 * carries a deterministic fingerprint (`id`), supporting evidence, heuristic
 * indicator, and an itemized priority breakdown. Large files or complex
 * functions are framed as maintenance candidates, not confirmed defects.
 */

export const DEBT_CATEGORIES = [
  'complexity',
  'size',
  'signature',
  'coupling',
  'cycles',
  'dead_code',
  'duplication',
  'architecture',
] as const;

export type DebtCategory = (typeof DEBT_CATEGORIES)[number];
export type DebtSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface DebtPriorityBreakdown {
  severityBase: number;
  complexityFactor: number;
  architecturalFactor: number;
  dependentFactor: number;
  confidenceFactor: number;
}

export interface DebtFinding {
  id: string; // stable fingerprint for historical comparisons
  category: DebtCategory;
  code: string;
  severity: DebtSeverity;
  priority: number; // 0–100 (distinct from Code Health Score)
  priorityBreakdown: DebtPriorityBreakdown;
  title: string;
  description: string;
  path: string;
  symbol?: string;
  line?: number;
  endLine?: number;
  evidence: string[];
  confidence: number; // 0–1
  heuristic: boolean;
  estimatedMaintenanceImpact: 'low' | 'medium' | 'high';
  suggestedRemediation: string;
  relatedFindingIds: string[];
}

export interface DebtHotspot {
  path: string;
  layer: ArchitectureLayer;
  debtScore: number;
  findingCount: number;
  criticalCount: number;
  highCount: number;
  healthScore: number;
  fanIn: number;
  fanOut: number;
  maxComplexity: number;
  loc: number;
}

export interface TechnicalDebtReport {
  version: number;
  disclaimer: string;
  repoHealthScore: number; // preserved from existing health.ts
  totalDebtScore: number; // distinct weighted debt pressure (0–100)
  findingCount: number;
  severityDistribution: Record<DebtSeverity, number>;
  categoryDistribution: Record<DebtCategory, number>;
  hotspots: DebtHotspot[];
  findings: DebtFinding[];
}

export interface DebtComparison {
  baseAnalysisId: string;
  headAnalysisId: string;
  debtDelta: number;
  newlyIntroduced: DebtFinding[];
  resolved: DebtFinding[];
  persistent: DebtFinding[];
  increasedSeverity: Array<{ finding: DebtFinding; previousSeverity: DebtSeverity }>;
  decreasedSeverity: Array<{ finding: DebtFinding; previousSeverity: DebtSeverity }>;
  summary: {
    newCount: number;
    resolvedCount: number;
    persistentCount: number;
    increasedCount: number;
    decreasedCount: number;
  };
}

const SEVERITY_RANK: Record<DebtSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

const SEVERITY_BASE: Record<DebtSeverity, number> = {
  low: 18,
  medium: 36,
  high: 56,
  critical: 72,
};

const CRITICAL_LAYERS = new Set<ArchitectureLayer>([
  'database',
  'auth',
  'middleware',
  'config',
  'shared',
  'services',
]);

function fingerprint(code: string, path: string, symbol?: string): string {
  return crypto
    .createHash('sha256')
    .update(`${code}|${toPosix(path)}|${symbol ?? ''}`)
    .digest('hex')
    .slice(0, 16);
}

function computePriority(params: {
  severity: DebtSeverity;
  complexity: number;
  layer: ArchitectureLayer;
  fanIn: number;
  confidence: number;
}): { priority: number; breakdown: DebtPriorityBreakdown } {
  const severityBase = SEVERITY_BASE[params.severity];
  const complexityFactor = Math.min(12, Math.floor(params.complexity / 3));
  const architecturalFactor = CRITICAL_LAYERS.has(params.layer) ? 10 : 0;
  const dependentFactor = Math.min(14, params.fanIn * 2);
  const confidenceFactor = Math.round((params.confidence - 0.5) * 10);

  const raw =
    severityBase +
    complexityFactor +
    architecturalFactor +
    dependentFactor +
    confidenceFactor;
  return {
    priority: Math.max(1, Math.min(100, Math.round(raw))),
    breakdown: {
      severityBase,
      complexityFactor,
      architecturalFactor,
      dependentFactor,
      confidenceFactor,
    },
  };
}

export function analyzeTechnicalDebt(
  built: BuiltGraph,
  cycles: CycleInfo[] = built.cycles ?? [],
  archReport?: ArchitectureReport
): TechnicalDebtReport {
  const fileHealths = scoreFiles(built);
  const healthByPath = new Map(fileHealths.map((h) => [toPosix(h.path), h]));
  const arch = archReport ?? analyzeArchitecture(built, cycles);

  const nodesByPath = new Map<string, GraphNodeData[]>();
  const fileNodes = built.nodes.filter((n) => n.kind === 'file' && n.path);
  const symbolNodes = built.nodes.filter(
    (n) => (n.kind === 'class' || n.kind === 'function' || n.kind === 'method') && n.path
  );

  for (const sym of symbolNodes) {
    const p = toPosix(sym.path!);
    const list = nodesByPath.get(p) ?? [];
    list.push(sym);
    nodesByPath.set(p, list);
  }

  const layerByPath = new Map<string, ArchitectureLayer>();
  for (const f of fileNodes) {
    const p = toPosix(f.path!);
    layerByPath.set(p, classifyFileLayer(p, nodesByPath.get(p) ?? []).layer);
  }

  const findings: DebtFinding[] = [];
  const pushFinding = (input: {
    category: DebtCategory;
    code: string;
    severity: DebtSeverity;
    title: string;
    description: string;
    path: string;
    symbol?: string;
    line?: number;
    endLine?: number;
    evidence: string[];
    confidence: number;
    heuristic: boolean;
    complexity?: number;
    fanIn?: number;
    suggestedRemediation: string;
  }): void => {
    const p = toPosix(input.path);
    const layer = layerByPath.get(p) ?? 'core';
    const { priority, breakdown } = computePriority({
      severity: input.severity,
      complexity: input.complexity ?? 0,
      layer,
      fanIn: input.fanIn ?? healthByPath.get(p)?.metrics.fanIn ?? 0,
      confidence: input.confidence,
    });
    const estimatedMaintenanceImpact: DebtFinding['estimatedMaintenanceImpact'] =
      input.severity === 'critical' || input.severity === 'high'
        ? 'high'
        : input.severity === 'medium'
          ? 'medium'
          : 'low';

    findings.push({
      id: fingerprint(input.code, p, input.symbol),
      category: input.category,
      code: input.code,
      severity: input.severity,
      priority,
      priorityBreakdown: breakdown,
      title: input.title,
      description: input.description,
      path: p,
      ...(input.symbol ? { symbol: input.symbol } : {}),
      ...(input.line ? { line: input.line } : {}),
      ...(input.endLine ? { endLine: input.endLine } : {}),
      evidence: input.evidence,
      confidence: input.confidence,
      heuristic: input.heuristic,
      estimatedMaintenanceImpact,
      suggestedRemediation: input.suggestedRemediation,
      relatedFindingIds: [],
    });
  };

  // 1. File-level & health-derived findings
  for (const h of fileHealths) {
    const p = toPosix(h.path);
    const m = h.metrics;

    if (m.loc > 400) {
      pushFinding({
        category: 'size',
        code: 'LARGE_FILE',
        severity: m.loc > 800 ? 'high' : 'medium',
        title: `Large file candidate: ${p}`,
        description: `${p} spans ${m.loc} lines of code. Large files can increase cognitive load and merge conflict frequency.`,
        path: p,
        evidence: [`LOC=${m.loc}`, `symbols=${m.symbolCount}`],
        confidence: 0.9,
        heuristic: true,
        fanIn: m.fanIn,
        complexity: m.maxComplexity,
        suggestedRemediation: 'Consider splitting cohesive responsibilities into smaller focused modules if changes frequently collide.',
      });
    }

    if (m.fanOut > 12) {
      pushFinding({
        category: 'coupling',
        code: 'HIGH_FAN_OUT',
        severity: m.fanOut > 18 ? 'high' : 'medium',
        title: `High fan-out: ${p}`,
        description: `${p} depends on ${m.fanOut} other files, making it sensitive to upstream changes.`,
        path: p,
        evidence: [`fanOut=${m.fanOut}`, `instability=${m.instability}`],
        confidence: 0.92,
        heuristic: false,
        fanIn: m.fanIn,
        suggestedRemediation: 'Group related dependencies behind a facade or inject focused collaborators.',
      });
    }

    if (m.fanIn > 10) {
      pushFinding({
        category: 'coupling',
        code: 'HIGH_FAN_IN',
        severity: m.fanIn > 16 ? 'high' : 'medium',
        title: `High fan-in hub: ${p}`,
        description: `${m.fanIn} files depend on ${p}; interface changes here carry a wide blast radius.`,
        path: p,
        evidence: [`fanIn=${m.fanIn}`, `instability=${m.instability}`],
        confidence: 0.95,
        heuristic: false,
        fanIn: m.fanIn,
        suggestedRemediation: 'Keep exports minimal and stable, and ensure strong regression test coverage.',
      });
    }

    if (m.deadCodeCandidate) {
      pushFinding({
        category: 'dead_code',
        code: 'DEAD_FILE_CANDIDATE',
        severity: 'low',
        title: `Potential unused file: ${p}`,
        description: `No internal imports point to ${p} and it is not a recognized entry point.`,
        path: p,
        evidence: [`fanIn=${m.fanIn}`, `LOC=${m.loc}`],
        confidence: 0.65,
        heuristic: true,
        suggestedRemediation: 'Confirm whether this file is loaded dynamically, referenced by scripts/config, or safe to remove.',
      });
    }
  }

  // 2. Symbol-level findings (complexity, length, params, large class, dead symbol)
  const incomingCalls = new Map<string, number>();
  for (const e of built.edges) {
    if (e.kind === 'calls') {
      incomingCalls.set(e.to, (incomingCalls.get(e.to) ?? 0) + 1);
    }
  }

  const patternBuckets = new Map<string, GraphNodeData[]>();
  for (const sym of symbolNodes) {
    const p = toPosix(sym.path!);
    const span =
      sym.loc !== undefined && sym.endLine !== undefined
        ? sym.endLine - sym.loc + 1
        : 0;

    if (sym.complexity !== undefined && sym.complexity > 10) {
      pushFinding({
        category: 'complexity',
        code: 'HIGH_COMPLEXITY',
        severity: sym.complexity > 20 ? 'critical' : sym.complexity > 15 ? 'high' : 'medium',
        title: `High complexity in ${sym.name ?? 'symbol'}`,
        description: `Cyclomatic complexity estimate is ${sym.complexity}, indicating many branching paths to test and maintain.`,
        path: p,
        symbol: sym.name,
        line: sym.loc,
        endLine: sym.endLine,
        evidence: [`cyclomaticEstimate=${sym.complexity}`],
        confidence: 0.85,
        heuristic: true,
        complexity: sym.complexity,
        suggestedRemediation: 'Extract cohesive helper functions, use early returns, or simplify nested conditionals.',
      });
    }

    if (sym.kind === 'class' && span > 200) {
      pushFinding({
        category: 'size',
        code: 'LARGE_CLASS',
        severity: span > 400 ? 'high' : 'medium',
        title: `Large class candidate: ${sym.name ?? 'class'}`,
        description: `Class spans ${span} lines, which may indicate multiple responsibilities.`,
        path: p,
        symbol: sym.name,
        line: sym.loc,
        endLine: sym.endLine,
        evidence: [`spanLines=${span}`],
        confidence: 0.82,
        heuristic: true,
        suggestedRemediation: 'Consider decomposing distinct responsibilities into collaborating services or helpers.',
      });
    } else if (sym.kind !== 'class' && span > 60) {
      pushFinding({
        category: 'size',
        code: 'LONG_FUNCTION',
        severity: span > 120 ? 'high' : 'medium',
        title: `Long function candidate: ${sym.name ?? 'function'}`,
        description: `Function spans ${span} lines (lines ${sym.loc}–${sym.endLine}).`,
        path: p,
        symbol: sym.name,
        line: sym.loc,
        endLine: sym.endLine,
        evidence: [`spanLines=${span}`],
        confidence: 0.85,
        heuristic: true,
        complexity: sym.complexity,
        suggestedRemediation: 'Break the function into smaller named steps with clear single responsibilities.',
      });
    }

    if ((sym.paramCount ?? 0) > 5) {
      pushFinding({
        category: 'signature',
        code: 'TOO_MANY_PARAMS',
        severity: (sym.paramCount ?? 0) > 7 ? 'medium' : 'low',
        title: `Excessive parameters: ${sym.name ?? 'function'}`,
        description: `Accepts ${sym.paramCount} parameters, increasing call-site error risk.`,
        path: p,
        symbol: sym.name,
        line: sym.loc,
        evidence: [`paramCount=${sym.paramCount}`],
        confidence: 0.9,
        heuristic: false,
        suggestedRemediation: 'Group related arguments into a typed options object.',
      });
    }

    if (
      sym.kind !== 'class' &&
      sym.exported === false &&
      (incomingCalls.get(sym.key) ?? 0) === 0
    ) {
      pushFinding({
        category: 'dead_code',
        code: 'DEAD_SYMBOL_CANDIDATE',
        severity: 'low',
        title: `Potential unused private ${sym.kind}: ${sym.name ?? 'symbol'}`,
        description: 'No static call edges target this non-exported symbol.',
        path: p,
        symbol: sym.name,
        line: sym.loc,
        evidence: ['exported=false', 'incomingCallEdges=0'],
        confidence: 0.55,
        heuristic: true,
        suggestedRemediation: 'Verify whether invoked dynamically or via callbacks before removing.',
      });
    }

    // Track repeated structural signatures for duplicate-code candidates
    if (sym.kind !== 'class' && sym.name && span >= 10) {
      const bucketKey = `${sym.kind}|${sym.name.toLowerCase()}|${sym.paramCount ?? 0}`;
      const list = patternBuckets.get(bucketKey) ?? [];
      list.push(sym);
      patternBuckets.set(bucketKey, list);
    }
  }

  // 3. Duplicate code candidates (heuristic structural similarity)
  for (const [bucketKey, syms] of patternBuckets.entries()) {
    const uniqueFiles = new Set(syms.map((s) => toPosix(s.path!)));
    if (uniqueFiles.size < 2) continue;
    const first = syms[0]!;
    pushFinding({
      category: 'duplication',
      code: 'DUPLICATE_SYMBOL_PATTERN',
      severity: uniqueFiles.size >= 3 ? 'medium' : 'low',
      title: `Repeated symbol pattern: ${first.name}`,
      description: `Found ${syms.length} '${first.kind}' definitions matching signature '${bucketKey}' across ${uniqueFiles.size} files.`,
      path: toPosix(first.path!),
      symbol: first.name,
      line: first.loc,
      evidence: syms.slice(0, 5).map((s) => `${toPosix(s.path!)}:${s.loc ?? '?'}`),
      confidence: 0.45,
      heuristic: true,
      suggestedRemediation: 'Inspect these symbols manually to see if shared logic should be extracted into a common utility.',
    });
  }

  // 4. Circular dependency findings
  for (const cycle of cycles) {
    const firstPath = toPosix(cycle.path[0] ?? 'unknown');
    pushFinding({
      category: 'cycles',
      code: 'CIRCULAR_DEPENDENCY',
      severity: cycle.severity === 'high' ? 'high' : cycle.severity === 'medium' ? 'medium' : 'low',
      title: `Circular dependency (${cycle.length} files)`,
      description: `Import cycle detected: ${cycle.path.join(' → ')}.`,
      path: firstPath,
      evidence: [
        `cycleLength=${cycle.length}`,
        ...(cycle.breakPoint
          ? [`suggestedBreak=${cycle.breakPoint.from} → ${cycle.breakPoint.to}`]
          : []),
      ],
      confidence: 0.96,
      heuristic: false,
      suggestedRemediation: cycle.breakPoint
        ? `Extract shared types or invert the dependency along ${cycle.breakPoint.from} → ${cycle.breakPoint.to}.`
        : 'Extract shared contracts into a lower-level module to break the cycle.',
    });
  }

  // 5. Architectural findings mapped into debt radar
  for (const af of arch.findings) {
    if (af.code !== 'UNEXPECTED_LAYER_DEPENDENCY' && af.code !== 'ARCHITECTURAL_BOTTLENECK') {
      continue;
    }
    const targetPath = af.references.files[0] ?? af.references.modules[0] ?? 'architecture';
    pushFinding({
      category: 'architecture',
      code: af.code,
      severity: af.severity === 'high' ? 'high' : 'medium',
      title: af.title,
      description: af.message,
      path: targetPath,
      evidence: af.evidence,
      confidence: 0.8,
      heuristic: true,
      suggestedRemediation:
        af.code === 'UNEXPECTED_LAYER_DEPENDENCY'
          ? 'Introduce an interface/service boundary so lower-level layers do not import upper-level modules.'
          : 'Monitor changes closely and consider splitting this bottleneck module into narrower interfaces.',
    });
  }

  // Link related findings in the same file
  const idsByPath = new Map<string, string[]>();
  for (const f of findings) {
    const list = idsByPath.get(f.path) ?? [];
    list.push(f.id);
    idsByPath.set(f.path, list);
  }
  for (const f of findings) {
    f.relatedFindingIds = (idsByPath.get(f.path) ?? []).filter((id) => id !== f.id).slice(0, 8);
  }

  // Deduplicate by stable fingerprint (keep highest priority)
  const deduped = new Map<string, DebtFinding>();
  for (const f of findings) {
    const existing = deduped.get(f.id);
    if (!existing || f.priority > existing.priority) deduped.set(f.id, f);
  }
  const finalFindings = [...deduped.values()].sort((a, b) => b.priority - a.priority);

  // Distributions
  const severityDistribution: Record<DebtSeverity, number> = {
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };
  const categoryDistribution: Record<DebtCategory, number> = {
    complexity: 0,
    size: 0,
    signature: 0,
    coupling: 0,
    cycles: 0,
    dead_code: 0,
    duplication: 0,
    architecture: 0,
  };
  for (const f of finalFindings) {
    severityDistribution[f.severity]++;
    categoryDistribution[f.category]++;
  }

  // File-level hotspots
  const findingsByFile = new Map<string, DebtFinding[]>();
  for (const f of finalFindings) {
    const list = findingsByFile.get(f.path) ?? [];
    list.push(f);
    findingsByFile.set(f.path, list);
  }

  const hotspots: DebtHotspot[] = [...findingsByFile.entries()]
    .map(([path, fileFindings]) => {
      const health = healthByPath.get(path);
      const debtScore = Math.min(
        100,
        Math.round(
          fileFindings.reduce((sum, f) => sum + f.priority * 0.45, 0)
        )
      );
      return {
        path,
        layer: layerByPath.get(path) ?? 'core',
        debtScore,
        findingCount: fileFindings.length,
        criticalCount: fileFindings.filter((f) => f.severity === 'critical').length,
        highCount: fileFindings.filter((f) => f.severity === 'high').length,
        healthScore: health?.score ?? 100,
        fanIn: health?.metrics.fanIn ?? 0,
        fanOut: health?.metrics.fanOut ?? 0,
        maxComplexity: health?.metrics.maxComplexity ?? 0,
        loc: health?.metrics.loc ?? 0,
      };
    })
    .sort((a, b) => b.debtScore - a.debtScore || b.findingCount - a.findingCount)
    .slice(0, 25);

  const totalDebtScore =
    finalFindings.length === 0
      ? 0
      : Math.min(
          100,
          Math.round(
            (severityDistribution.critical * 18 +
              severityDistribution.high * 10 +
              severityDistribution.medium * 4 +
              severityDistribution.low * 1)
          )
        );

  return {
    version: 1,
    disclaimer:
      'Technical debt findings highlight potential maintenance risks derived from static heuristics and graph metrics. Heuristic findings should be reviewed in context — they are not confirmed defects.',
    repoHealthScore: repoHealthScore(fileHealths),
    totalDebtScore,
    findingCount: finalFindings.length,
    severityDistribution,
    categoryDistribution,
    hotspots,
    findings: finalFindings,
  };
}

/** Compares two debt reports using stable finding fingerprints. */
export function compareDebtReports(
  baseAnalysisId: string,
  base: TechnicalDebtReport,
  headAnalysisId: string,
  head: TechnicalDebtReport
): DebtComparison {
  const baseById = new Map(base.findings.map((f) => [f.id, f]));
  const headById = new Map(head.findings.map((f) => [f.id, f]));

  const newlyIntroduced: DebtFinding[] = [];
  const resolved: DebtFinding[] = [];
  const persistent: DebtFinding[] = [];
  const increasedSeverity: DebtComparison['increasedSeverity'] = [];
  const decreasedSeverity: DebtComparison['decreasedSeverity'] = [];

  for (const h of head.findings) {
    const b = baseById.get(h.id);
    if (!b) {
      newlyIntroduced.push(h);
    } else {
      persistent.push(h);
      if (SEVERITY_RANK[h.severity] > SEVERITY_RANK[b.severity]) {
        increasedSeverity.push({ finding: h, previousSeverity: b.severity });
      } else if (SEVERITY_RANK[h.severity] < SEVERITY_RANK[b.severity]) {
        decreasedSeverity.push({ finding: h, previousSeverity: b.severity });
      }
    }
  }

  for (const b of base.findings) {
    if (!headById.has(b.id)) resolved.push(b);
  }

  return {
    baseAnalysisId,
    headAnalysisId,
    debtDelta: head.totalDebtScore - base.totalDebtScore,
    newlyIntroduced,
    resolved,
    persistent,
    increasedSeverity,
    decreasedSeverity,
    summary: {
      newCount: newlyIntroduced.length,
      resolvedCount: resolved.length,
      persistentCount: persistent.length,
      increasedCount: increasedSeverity.length,
      decreasedCount: decreasedSeverity.length,
    },
  };
}
