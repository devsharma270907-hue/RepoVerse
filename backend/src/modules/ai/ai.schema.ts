import { z } from 'zod';

export const explainSchema = {
  body: z.object({
    node: z
      .string()
      .trim()
      .min(1, 'Node key is required (e.g. "file:src/index.ts" or "sym:src/index.ts#main")')
      .max(300),
  }),
};

export const searchSchema = {
  body: z.object({
    query: z
      .string()
      .trim()
      .min(2, 'Query must be at least 2 characters')
      .max(300),
  }),
};

/** Zod-validated Claude output for explanations (PRD §10.3). */
export const explanationOutputSchema = z.object({
  summary: z.string().min(1).max(2000),
  keyPoints: z.array(z.string().min(1).max(500)).max(10),
  potentialIssues: z.array(z.string().min(1).max(500)).max(10),
});

export type ExplanationOutput = z.infer<typeof explanationOutputSchema>;

/** Zod-validated Claude output for Smart Search synthesis (PRD §10.2). */
export const searchSynthesisSchema = z.object({
  results: z
    .array(
      z.object({
        nodeKey: z.string().min(1).max(300),
        why: z.string().min(1).max(300),
      })
    )
    .max(10),
});

export type SearchSynthesisOutput = z.infer<typeof searchSynthesisSchema>;

// ── Conversational Ask Your Codebase (Phase 4) ───────────────────────────

export const conversationIdParamSchema = {
  params: z.object({
    conversationId: z
      .string()
      .regex(/^[0-9a-fA-F]{24}$/, 'Invalid conversation id'),
  }),
};

export const createConversationSchema = {
  body: z.object({
    title: z.string().trim().min(1).max(120).optional(),
  }),
};

export const sendMessageSchema = {
  body: z.object({
    question: z
      .string()
      .trim()
      .min(2, 'Question must be at least 2 characters')
      .max(2000, 'Question must be at most 2000 characters'),
  }),
};

export const evidenceQuerySchema = {
  query: z.object({
    query: z
      .string()
      .trim()
      .min(2, 'query parameter must be at least 2 characters')
      .max(300),
  }),
};

/** Zod-validated Claude output for Ask Your Codebase answers (Phase 4). */
export const codebaseAnswerOutputSchema = z.object({
  answer: z.string().min(1).max(6000),
  insufficientEvidence: z.boolean().default(false),
  citations: z
    .array(
      z.object({
        nodeKey: z.string().min(1).max(300),
        why: z.string().min(1).max(400),
      })
    )
    .max(12)
    .default([]),
  executionFlow: z
    .array(
      z.object({
        step: z.number().int().positive(),
        path: z.string().min(1).max(300),
        symbol: z.string().max(200).optional(),
        layer: z.string().max(60).optional(),
        edgeKind: z.string().max(30).optional(),
        certainty: z.enum(['confirmed', 'inferred']).default('inferred'),
        description: z.string().min(1).max(400),
      })
    )
    .max(12)
    .default([]),
  relatedDependencies: z.array(z.string().min(1).max(300)).max(20).default([]),
  evidenceLimitations: z.array(z.string().min(1).max(400)).max(8).default([]),
});

export type CodebaseAnswerOutput = z.infer<typeof codebaseAnswerOutputSchema>;
