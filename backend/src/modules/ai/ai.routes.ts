import express, { Router } from 'express';
import { explainNode, smartSearch } from './ai.controller';
import {
  createConversation,
  deleteConversation,
  getConversation,
  getConversationEvidence,
  listConversations,
  sendMessage,
} from './conversation.controller';
import {
  conversationIdParamSchema,
  createConversationSchema,
  evidenceQuerySchema,
  explainSchema,
  searchSchema,
  sendMessageSchema,
} from './ai.schema';
import { requireAuth } from '../../middleware/requireAuth';
import { aiBudget } from '../../middleware/aiBudget';
import { aiRateLimit } from '../../middleware/rateLimiters';
import { validate } from '../../middleware/validate';
import { idParamSchema } from '../repos/repos.schema';

const router = Router();

// Auth + per-minute rate limit + per-user monthly token budget on every
// AI call (PRD §9)
router.use('/analyses/:id', requireAuth, aiRateLimit, aiBudget);

// POST /api/v1/ai/analyses/:id/explain — grounded AI explanation
router.post(
  '/analyses/:id/explain',
  validate({ ...idParamSchema, ...explainSchema }),
  explainNode
);

// POST /api/v1/ai/analyses/:id/search — Smart Search (keyword + semantic + LLM synthesis)
router.post(
  '/analyses/:id/search',
  validate({ ...idParamSchema, ...searchSchema }),
  smartSearch
);

// ── Conversational Ask Your Codebase (Phase 4) ───────────────────────────

router.post(
  '/analyses/:id/conversations',
  validate({ ...idParamSchema, ...createConversationSchema }),
  createConversation
);

router.get(
  '/analyses/:id/conversations',
  validate(idParamSchema),
  listConversations
);

router.get(
  '/conversations/:conversationId',
  requireAuth,
  validate(conversationIdParamSchema),
  getConversation
);

router.delete(
  '/conversations/:conversationId',
  requireAuth,
  validate(conversationIdParamSchema),
  deleteConversation
);

router.get(
  '/conversations/:conversationId/evidence',
  requireAuth,
  validate({ ...conversationIdParamSchema, ...evidenceQuerySchema }),
  getConversationEvidence
);

// Route-scoped body limit (32kb) while global limit stays tight (10kb)
router.post(
  '/conversations/:conversationId/messages',
  requireAuth,
  aiRateLimit,
  aiBudget,
  express.json({ limit: '32kb' }),
  validate({ ...conversationIdParamSchema, ...sendMessageSchema }),
  sendMessage
);

export default router;
