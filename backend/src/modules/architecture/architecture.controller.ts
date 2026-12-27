import { Request, Response, NextFunction } from 'express';
import { getDoneAnalysisOrThrow } from '../graph/graph.controller';
import { loadBuiltGraph } from '../graph/graphLoader';
import {
  analyzeArchitecture,
  ArchitectureReport,
  ARCHITECTURE_LAYERS,
} from '../../services/analyzer/architecture';
import { ArchitectureSnapshot } from './architectureSnapshot.model';
import { AppError } from '../../utils/appError';
import { z } from 'zod';

const ARCHITECTURE_VERSION = 1;

/**
 * Loads a cached Architectural X-Ray report for a completed analysis, or
 * computes and caches it once from the persisted graph (no re-parsing).
 */
export async function getOrComputeArchitecture(
  analysis: Awaited<ReturnType<typeof getDoneAnalysisOrThrow>>
): Promise<{ report: ArchitectureReport; cached: boolean }> {
  const existing = await ArchitectureSnapshot.findOne({
    analysisId: analysis._id,
    version: ARCHITECTURE_VERSION,
  }).lean();

  if (existing?.report) {
    return { report: existing.report as ArchitectureReport, cached: true };
  }

  const built = await loadBuiltGraph(analysis._id);
  const report = analyzeArchitecture(built, analysis.cycles ?? []);

  try {
    await ArchitectureSnapshot.updateOne(
      { analysisId: analysis._id },
      {
        $setOnInsert: {
          analysisId: analysis._id,
          repoId: analysis.repoId,
          userId: analysis.userId,
          commitSha: analysis.commitSha,
          version: ARCHITECTURE_VERSION,
          report,
        },
      },
      { upsert: true }
    );
  } catch {
    // Cache write contention is benign — return computed report
  }

  return { report, cached: false };
}

/** GET /api/v1/insights/:id/architecture — overview */
export async function getArchitectureOverview(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await getDoneAnalysisOrThrow(req);
    const { report, cached } = await getOrComputeArchitecture(analysis);

    res.status(200).json({
      success: true,
      data: {
        analysisId: String(analysis._id),
        commitSha: analysis.commitSha ?? null,
        cached,
        version: report.version,
        primaryPattern: report.primaryPattern,
        patternConfidence: report.patternConfidence,
        patterns: report.patterns,
        layers: report.layers,
        entryPoints: report.entryPoints,
        metrics: report.metrics,
        findingsCount: report.findings.length,
        findings: report.findings.slice(0, 10),
      },
    });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/insights/:id/architecture/layers */
export async function getArchitectureLayers(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await getDoneAnalysisOrThrow(req);
    const { report, cached } = await getOrComputeArchitecture(analysis);

    res.status(200).json({
      success: true,
      data: {
        analysisId: String(analysis._id),
        cached,
        layers: report.layers,
        relationships: report.relationships.layers,
        count: report.layers.length,
      },
    });
  } catch (err) {
    next(err);
  }
}

export const modulesQuerySchema = {
  query: z.object({
    layer: z.enum(ARCHITECTURE_LAYERS).optional(),
    role: z
      .enum(['entrypoint', 'hub', 'orchestrator', 'leaf', 'isolated', 'standard'])
      .optional(),
  }),
};

/** GET /api/v1/insights/:id/architecture/modules?layer=&role= */
export async function getArchitectureModules(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await getDoneAnalysisOrThrow(req);
    const { report, cached } = await getOrComputeArchitecture(analysis);
    const layer = typeof req.query.layer === 'string' ? req.query.layer : undefined;
    const role = typeof req.query.role === 'string' ? req.query.role : undefined;

    const modules = report.modules.filter((m) => {
      if (layer && m.primaryLayer !== layer) return false;
      if (role && m.role !== role) return false;
      return true;
    });

    res.status(200).json({
      success: true,
      data: {
        analysisId: String(analysis._id),
        cached,
        modules,
        count: modules.length,
      },
    });
  } catch (err) {
    next(err);
  }
}

export const moduleDetailQuerySchema = {
  query: z.object({
    module: z.string().trim().min(1, 'module query parameter is required'),
  }),
};

/** GET /api/v1/insights/:id/architecture/module?module=<id> */
export async function getArchitectureModuleDetail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await getDoneAnalysisOrThrow(req);
    const { report, cached } = await getOrComputeArchitecture(analysis);
    const moduleId = String(req.query.module);

    const mod = report.modules.find((m) => m.id === moduleId);
    if (!mod) {
      throw new AppError(404, 'MODULE_NOT_FOUND', `No module with id '${moduleId}'`);
    }

    const incoming = report.relationships.modules.filter((r) => r.to === moduleId);
    const outgoing = report.relationships.modules.filter((r) => r.from === moduleId);
    const findings = report.findings.filter((f) =>
      f.references.modules.includes(moduleId)
    );
    const components = report.components.filter((c) => mod.files.includes(c.path));

    res.status(200).json({
      success: true,
      data: {
        analysisId: String(analysis._id),
        cached,
        module: mod,
        incoming,
        outgoing,
        findings,
        components,
      },
    });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/insights/:id/architecture/relationships */
export async function getArchitectureRelationships(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await getDoneAnalysisOrThrow(req);
    const { report, cached } = await getOrComputeArchitecture(analysis);

    res.status(200).json({
      success: true,
      data: {
        analysisId: String(analysis._id),
        cached,
        modules: report.relationships.modules,
        layers: report.relationships.layers,
        unexpectedCount: report.metrics.unexpectedDependencyCount,
        circularCount: report.metrics.circularRelationshipCount,
      },
    });
  } catch (err) {
    next(err);
  }
}

export const findingsQuerySchema = {
  query: z.object({
    severity: z.enum(['low', 'medium', 'high']).optional(),
  }),
};

/** GET /api/v1/insights/:id/architecture/findings?severity= */
export async function getArchitectureFindings(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await getDoneAnalysisOrThrow(req);
    const { report, cached } = await getOrComputeArchitecture(analysis);
    const severity =
      typeof req.query.severity === 'string' ? req.query.severity : undefined;

    const findings = report.findings.filter((f) =>
      severity ? f.severity === severity : true
    );

    res.status(200).json({
      success: true,
      data: {
        analysisId: String(analysis._id),
        cached,
        findings,
        count: findings.length,
      },
    });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/insights/:id/architecture/metrics */
export async function getArchitectureMetrics(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await getDoneAnalysisOrThrow(req);
    const { report, cached } = await getOrComputeArchitecture(analysis);

    res.status(200).json({
      success: true,
      data: {
        analysisId: String(analysis._id),
        cached,
        primaryPattern: report.primaryPattern,
        patternConfidence: report.patternConfidence,
        metrics: report.metrics,
      },
    });
  } catch (err) {
    next(err);
  }
}
