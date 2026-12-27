import { Router } from 'express';
import { getCycles, getHealth, getImpact } from './insights.controller';
import {
  findingsQuerySchema,
  getArchitectureFindings,
  getArchitectureLayers,
  getArchitectureMetrics,
  getArchitectureModuleDetail,
  getArchitectureModules,
  getArchitectureOverview,
  getArchitectureRelationships,
  moduleDetailQuerySchema,
  modulesQuerySchema,
} from '../architecture/architecture.controller';
import {
  exploreComponentDependencies,
  exploreDependenciesSchema,
  exportImpactQuerySchema,
  exportImpactReport,
  getImpactReport,
  listImpactReports,
  reportIdParamSchema,
  simulateImpact,
  simulateImpactSchema,
} from './impactSimulator.controller';
import {
  compareDebt,
  compareDebtParamsSchema,
  debtFindingsQuerySchema,
  findingIdParamSchema,
  getDebtDistributions,
  getDebtFindingDetail,
  getDebtHotspots,
  getDebtOverview,
  getDebtReport,
  listDebtFindings,
  remediateDebtFinding,
} from './technicalDebt.controller';
import { aiBudget } from '../../middleware/aiBudget';
import { aiRateLimit } from '../../middleware/rateLimiters';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import { idParamSchema } from '../repos/repos.schema';
import { impactQuerySchema } from './insights.controller';

const router = Router();

router.use('/', requireAuth);

// GET /api/v1/insights/:id/cycles — circular dependency report
router.get('/:id/cycles', validate(idParamSchema), getCycles);

// GET /api/v1/insights/:id/health — per-file health scores + repo score
router.get('/:id/health', validate(idParamSchema), getHealth);

// GET /api/v1/insights/:id/impact?node=<file path> — transitive dependents
router.get(
  '/:id/impact',
  validate({ ...idParamSchema, ...impactQuerySchema }),
  getImpact
);

// Change Impact Simulator (Phase 3 — extends existing BFS impact)
router.post(
  '/:id/impact/simulate',
  validate({ ...idParamSchema, ...simulateImpactSchema }),
  simulateImpact
);
router.get(
  '/:id/impact/explore',
  validate({ ...idParamSchema, ...exploreDependenciesSchema }),
  exploreComponentDependencies
);
router.get(
  '/:id/impact/reports',
  validate(idParamSchema),
  listImpactReports
);
router.get(
  '/:id/impact/reports/:reportId',
  validate(reportIdParamSchema),
  getImpactReport
);
router.get(
  '/:id/impact/reports/:reportId/export',
  validate({ ...reportIdParamSchema, ...exportImpactQuerySchema }),
  exportImpactReport
);

// Technical Debt Radar (Phase 5 — builds on existing Code Health Score)
router.get('/:id/debt', validate(idParamSchema), getDebtOverview);
router.get(
  '/:id/debt/findings',
  validate({ ...idParamSchema, ...debtFindingsQuerySchema }),
  listDebtFindings
);
router.get(
  '/:id/debt/findings/:findingId',
  validate(findingIdParamSchema),
  getDebtFindingDetail
);
router.post(
  '/:id/debt/findings/:findingId/remediate',
  aiRateLimit,
  aiBudget,
  validate(findingIdParamSchema),
  remediateDebtFinding
);
router.get(
  '/:id/debt/distributions',
  validate(idParamSchema),
  getDebtDistributions
);
router.get('/:id/debt/hotspots', validate(idParamSchema), getDebtHotspots);
router.get('/:id/debt/report', validate(idParamSchema), getDebtReport);
router.get(
  '/:id/debt/compare/:otherAnalysisId',
  validate(compareDebtParamsSchema),
  compareDebt
);

// Architectural X-Ray (Phase 2)
router.get('/:id/architecture', validate(idParamSchema), getArchitectureOverview);
router.get('/:id/architecture/layers', validate(idParamSchema), getArchitectureLayers);
router.get(
  '/:id/architecture/modules',
  validate({ ...idParamSchema, ...modulesQuerySchema }),
  getArchitectureModules
);
router.get(
  '/:id/architecture/module',
  validate({ ...idParamSchema, ...moduleDetailQuerySchema }),
  getArchitectureModuleDetail
);
router.get(
  '/:id/architecture/relationships',
  validate(idParamSchema),
  getArchitectureRelationships
);
router.get(
  '/:id/architecture/findings',
  validate({ ...idParamSchema, ...findingsQuerySchema }),
  getArchitectureFindings
);
router.get('/:id/architecture/metrics', validate(idParamSchema), getArchitectureMetrics);

export default router;
