import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getDoneAnalysisOrThrow } from '../graph/graph.controller';
import { loadBuiltGraph } from '../graph/graphLoader';
import {
  CHANGE_TYPES,
  ImpactSimulationResult,
  simulateChangeImpact,
} from '../../services/analyzer/impactSimulator';
import { ImpactReport } from './impactReport.model';
import { assertOwnership } from '../../utils/ownershipCheck';
import { requireParam } from '../../middleware/validate';
import { AppError } from '../../utils/appError';

export const simulateImpactSchema = {
  body: z.object({
    target: z
      .string()
      .trim()
      .min(1, 'target is required (file path, node key, or module id)')
      .max(300),
    changeType: z.enum(CHANGE_TYPES),
    scope: z.enum(['file', 'symbol', 'class', 'module']).optional(),
    maxDepth: z.coerce.number().int().min(1).max(8).default(5).optional(),
  }),
};

export const exploreDependenciesSchema = {
  query: z.object({
    target: z
      .string()
      .trim()
      .min(1, 'target query parameter is required')
      .max(300),
    maxDepth: z.coerce.number().int().min(1).max(8).default(3),
  }),
};

export const reportIdParamSchema = {
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid analysis id'),
    reportId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid report id'),
  }),
};

export const exportImpactQuerySchema = {
  query: z.object({
    format: z.enum(['json', 'markdown']).default('json'),
  }),
};

function renderMarkdownReport(doc: {
  id: string;
  target: string;
  changeType: string;
  commitSha?: string;
  createdAt: Date;
  result: ImpactSimulationResult;
}): string {
  const r = doc.result;
  const lines = [
    `# RepoVerse Change Impact Report`,
    ``,
    `- **Report ID:** \`${doc.id}\``,
    `- **Target:** \`${r.target.input}\` (${r.target.scope}, layer: \`${r.target.layer}\`)`,
    `- **Change Type:** \`${doc.changeType}\``,
    `- **Commit SHA:** \`${doc.commitSha ?? 'unknown'}\``,
    `- **Risk Score:** **${r.risk.score}/100** (\`${r.risk.category}\`)`,
    `- **Parsing Confidence:** ${Math.round(r.risk.parsingConfidence * 100)}%`,
    `- **Generated:** ${doc.createdAt.toISOString()}`,
    ``,
    `> ${r.disclaimer}`,
    ``,
    `## Summary`,
    `- Direct dependents: ${r.summary.directDependents}`,
    `- Transitive dependents: ${r.summary.transitiveDependents}`,
    `- Affected files: ${r.summary.affectedFileCount}`,
    `- Affected symbols: ${r.summary.affectedSymbolCount}`,
    `- Affected layers: ${r.affectedLayers.join(', ') || '(none)'}`,
    `- Confirmed relationships: ${r.summary.confirmedCount}`,
    `- Inferred relationships: ${r.summary.inferredCount}`,
    ``,
    `## Risk Reasons`,
    ...r.risk.reasons.map((reason) => `- ${reason}`),
    ``,
    `## Affected Files`,
    ...(r.affectedFiles.length > 0
      ? r.affectedFiles.map((f) => `- \`${f}\``)
      : ['- (none)']),
    ``,
    `## Recommended Verification Steps`,
    ...r.suggestedVerificationSteps.map((s) => `- ${s}`),
    ``,
    `## Recommended Tests`,
    ...(r.recommendedTests.length > 0
      ? r.recommendedTests.map((t) => `- ${t}`)
      : ['- (none)']),
  ];
  return lines.join('\n');
}

/** POST /api/v1/insights/:id/impact/simulate */
export async function simulateImpact(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await getDoneAnalysisOrThrow(req);
    const built = await loadBuiltGraph(analysis._id);

    const result = simulateChangeImpact(built, analysis.cycles ?? [], {
      target: String(req.body.target),
      changeType: req.body.changeType,
      scope: req.body.scope,
      maxDepth: req.body.maxDepth,
    });

    const report = await ImpactReport.create({
      userId: req.user!.id,
      repoId: analysis.repoId,
      analysisId: analysis._id,
      commitSha: analysis.commitSha,
      target: String(req.body.target),
      changeType: req.body.changeType,
      result,
    });

    res.status(201).json({
      success: true,
      data: {
        reportId: String(report._id),
        analysisId: String(analysis._id),
        commitSha: analysis.commitSha ?? null,
        createdAt: report.createdAt,
        ...result,
      },
    });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/insights/:id/impact/explore?target=<key>&maxDepth=3 */
export async function exploreComponentDependencies(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await getDoneAnalysisOrThrow(req);
    const built = await loadBuiltGraph(analysis._id);
    const maxDepth = Math.min(Math.max(Number(req.query.maxDepth ?? 3) || 3, 1), 8);

    const result = simulateChangeImpact(built, analysis.cycles ?? [], {
      target: String(req.query.target),
      changeType: 'change_module_interface',
      maxDepth,
    });

    res.status(200).json({
      success: true,
      data: {
        analysisId: String(analysis._id),
        target: result.target,
        summary: result.summary,
        relationships: result.relationships,
        directDependents: result.directDependents,
        transitiveDependents: result.transitiveDependents,
        directDependencies: result.directDependencies,
        transitiveDependencies: result.transitiveDependencies,
        affectedLayers: result.affectedLayers,
        dependencyPaths: result.dependencyPaths,
        uncertainRelationships: result.uncertainRelationships,
      },
    });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/insights/:id/impact/reports */
export async function listImpactReports(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await getDoneAnalysisOrThrow(req);
    const reports = await ImpactReport.find({
      analysisId: analysis._id,
      userId: req.user!.id,
      isDeleted: false,
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.status(200).json({
      success: true,
      data: {
        analysisId: String(analysis._id),
        reports: reports.map((r) => ({
          id: String(r._id),
          target: r.target,
          changeType: r.changeType,
          riskScore: (r.result as ImpactSimulationResult).risk.score,
          riskCategory: (r.result as ImpactSimulationResult).risk.category,
          affectedFileCount: (r.result as ImpactSimulationResult).summary.affectedFileCount,
          createdAt: r.createdAt,
        })),
        count: reports.length,
      },
    });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/insights/:id/impact/reports/:reportId */
export async function getImpactReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await getDoneAnalysisOrThrow(req);
    const report = await assertOwnership(
      ImpactReport,
      requireParam(req, 'reportId'),
      req.user!.id
    );
    if (String(report.analysisId) !== String(analysis._id)) {
      throw new AppError(404, 'NOT_FOUND', 'Impact report not found for this analysis');
    }

    res.status(200).json({
      success: true,
      data: {
        reportId: String(report._id),
        analysisId: String(report.analysisId),
        commitSha: report.commitSha ?? null,
        createdAt: report.createdAt,
        ...(report.result as ImpactSimulationResult),
      },
    });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/insights/:id/impact/reports/:reportId/export?format=json|markdown */
export async function exportImpactReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await getDoneAnalysisOrThrow(req);
    const report = await assertOwnership(
      ImpactReport,
      requireParam(req, 'reportId'),
      req.user!.id
    );
    if (String(report.analysisId) !== String(analysis._id)) {
      throw new AppError(404, 'NOT_FOUND', 'Impact report not found for this analysis');
    }

    const format = req.query.format === 'markdown' ? 'markdown' : 'json';
    if (format === 'markdown') {
      const md = renderMarkdownReport({
        id: String(report._id),
        target: report.target,
        changeType: report.changeType,
        commitSha: report.commitSha,
        createdAt: report.createdAt,
        result: report.result as ImpactSimulationResult,
      });
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="impact-report-${String(report._id)}.md"`
      );
      res.status(200).send(md);
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        reportId: String(report._id),
        analysisId: String(report.analysisId),
        commitSha: report.commitSha ?? null,
        createdAt: report.createdAt,
        ...(report.result as ImpactSimulationResult),
      },
    });
  } catch (err) {
    next(err);
  }
}
