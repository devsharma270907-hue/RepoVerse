import { Router } from 'express';
import {
  analyzeCommit,
  analyzeCommitSchema,
  commitListQuerySchema,
  commitShaParamSchema,
  compareArchitectureEvolution,
  compareIdsParamSchema,
  compareVersions,
  exportComparison,
  getCommit,
  getRepoHistory,
  listCommits,
} from './evolution.controller';
import { requireAuth } from '../../middleware/requireAuth';
import { aiBudget } from '../../middleware/aiBudget';
import { aiRateLimit } from '../../middleware/rateLimiters';
import { validate } from '../../middleware/validate';
import { idParamSchema } from '../repos/repos.schema';
import { z } from 'zod';

const router = Router();

router.use('/', requireAuth);

const exportQuerySchema = {
  query: z.object({
    format: z.enum(['json', 'markdown']).default('json'),
  }),
};

// Commit intelligence
router.get(
  '/repos/:id/commits',
  validate({ ...idParamSchema, ...commitListQuerySchema }),
  listCommits
);
router.get(
  '/repos/:id/commits/:sha',
  validate(commitShaParamSchema),
  getCommit
);
router.post(
  '/repos/:id/commits/:sha/analyze',
  aiRateLimit,
  aiBudget,
  validate({ ...commitShaParamSchema, ...analyzeCommitSchema }),
  analyzeCommit
);

// Historical metrics timeline
router.get('/repos/:id/history', validate(idParamSchema), getRepoHistory);

// Version comparison & evolution exports
router.get(
  '/compare/:baseId/:headId',
  validate(compareIdsParamSchema),
  compareVersions
);
router.get(
  '/compare/:baseId/:headId/architecture',
  validate(compareIdsParamSchema),
  compareArchitectureEvolution
);
router.get(
  '/compare/:baseId/:headId/export',
  validate({ ...compareIdsParamSchema, ...exportQuerySchema }),
  exportComparison
);

export default router;
