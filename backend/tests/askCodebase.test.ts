import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import * as aiClient from '../src/services/ai/client';
import app from '../src/app';
import { startTestDB, stopTestDB } from './helpers/db';
import { bearer, registerUser } from './helpers/http';
import { Repo } from '../src/modules/repos/repo.model';
import { Analysis } from '../src/modules/analyses/analysis.model';
import { GraphNode } from '../src/modules/graph/graphNode.model';
import { GraphEdge } from '../src/modules/graph/graphEdge.model';
import { AiUsage } from '../src/modules/ai/usage.model';

beforeAll(async () => {
  await startTestDB();
});

afterAll(async () => {
  await stopTestDB();
});

beforeEach(async () => {
  vi.restoreAllMocks();
  await mongoose.connection.db?.dropDatabase();
});

async function seedRepoAndAnalysis(email: string) {
  const userDoc = await mongoose.connection.db
    ?.collection('users')
    .findOne({ email });
  const repo = await Repo.create({
    userId: userDoc!._id,
    githubOwner: 'octocat',
    githubName: 'ask-demo',
    url: 'https://github.com/octocat/ask-demo',
    branch: 'main',
  });
  const analysis = await Analysis.create({
    userId: userDoc!._id,
    repoId: repo._id,
    status: 'done',
    progress: 100,
    commitSha: 'c0ffee1',
    finishedAt: new Date(),
  });

  await GraphNode.insertMany([
    {
      analysisId: analysis._id,
      repoId: repo._id,
      userId: userDoc!._id,
      key: 'file:src/routes/auth.routes.ts',
      kind: 'file',
      path: 'src/routes/auth.routes.ts',
      loc: 30,
      fanIn: 0,
      fanOut: 1,
    },
    {
      analysisId: analysis._id,
      repoId: repo._id,
      userId: userDoc!._id,
      key: 'file:src/services/auth.service.ts',
      kind: 'file',
      path: 'src/services/auth.service.ts',
      loc: 90,
      fanIn: 1,
      fanOut: 1,
    },
    {
      analysisId: analysis._id,
      repoId: repo._id,
      userId: userDoc!._id,
      key: 'sym:src/services/auth.service.ts#loginUser',
      kind: 'function',
      path: 'src/services/auth.service.ts',
      name: 'loginUser',
      loc: 20,
      endLine: 55,
      exported: true,
      fanIn: 1,
      fanOut: 0,
    },
    {
      analysisId: analysis._id,
      repoId: repo._id,
      userId: userDoc!._id,
      key: 'file:src/config/db.ts',
      kind: 'file',
      path: 'src/config/db.ts',
      loc: 25,
      fanIn: 1,
      fanOut: 0,
    },
  ]);

  await GraphEdge.insertMany([
    {
      analysisId: analysis._id,
      repoId: repo._id,
      userId: userDoc!._id,
      from: 'file:src/routes/auth.routes.ts',
      to: 'file:src/services/auth.service.ts',
      kind: 'imports',
    },
    {
      analysisId: analysis._id,
      repoId: repo._id,
      userId: userDoc!._id,
      from: 'file:src/services/auth.service.ts',
      to: 'file:src/config/db.ts',
      kind: 'imports',
    },
  ]);

  return { userId: String(userDoc!._id), repoId: String(repo._id), analysisId: String(analysis._id) };
}

describe('Phase 4 — Ask Your Codebase', () => {
  it('supports conversation CRUD, evidence retrieval, strict ownership isolation, and deletion', async () => {
    const owner = await registerUser({
      name: 'Ask Owner',
      email: 'ask-owner@example.com',
      password: 'Password123!',
    });
    const stranger = await registerUser({
      name: 'Ask Stranger',
      email: 'ask-stranger@example.com',
      password: 'Password123!',
    });
    const { analysisId } = await seedRepoAndAnalysis('ask-owner@example.com');

    // Create conversation
    const created = await request(app)
      .post(`/api/v1/ai/analyses/${analysisId}/conversations`)
      .set(bearer(owner.accessToken))
      .send({ title: 'Auth flow check' });
    expect(created.status).toBe(201);
    const convoId = created.body.data.conversation.id;

    // Cross-user access → 404
    const crossRead = await request(app)
      .get(`/api/v1/ai/conversations/${convoId}`)
      .set(bearer(stranger.accessToken));
    expect(crossRead.status).toBe(404);

    // Retrieve evidence without invoking LLM
    const ev = await request(app)
      .get(`/api/v1/ai/conversations/${convoId}/evidence?query=How+does+login+auth+work`)
      .set(bearer(owner.accessToken));
    expect(ev.status).toBe(200);
    expect(ev.body.data.hasSufficientEvidence).toBe(true);
    expect(ev.body.data.isFlowQuery).toBe(true);
    expect(
      ev.body.data.evidence.some((e: { path: string }) => e.path === 'src/services/auth.service.ts')
    ).toBe(true);

    // List conversations
    const list = await request(app)
      .get(`/api/v1/ai/analyses/${analysisId}/conversations`)
      .set(bearer(owner.accessToken));
    expect(list.status).toBe(200);
    expect(list.body.data.count).toBe(1);

    // Delete conversation
    const del = await request(app)
      .delete(`/api/v1/ai/conversations/${convoId}`)
      .set(bearer(owner.accessToken));
    expect(del.status).toBe(200);

    const afterDel = await request(app)
      .get(`/api/v1/ai/conversations/${convoId}`)
      .set(bearer(owner.accessToken));
    expect(afterDel.status).toBe(404);
  });

  it('grounds Claude answers to retrieved citations and strips hallucinated nodeKeys', async () => {
    vi.spyOn(aiClient, 'isAiConfigured').mockReturnValue(true);
    vi.spyOn(aiClient, 'callClaudeStructured').mockResolvedValue({
      model: 'claude-sonnet-5',
      usage: { inputTokens: 120, outputTokens: 80 },
      data: {
        answer: 'Login is handled by loginUser in src/services/auth.service.ts.',
        insufficientEvidence: false,
        citations: [
          { nodeKey: 'sym:src/services/auth.service.ts#loginUser', why: 'Implements login flow' },
          { nodeKey: 'file:src/hallucinated/nope.ts', why: 'Invented citation' },
        ],
        executionFlow: [
          {
            step: 1,
            path: 'src/routes/auth.routes.ts',
            layer: 'api',
            certainty: 'confirmed',
            description: 'Receives login HTTP request',
          },
          {
            step: 2,
            path: 'src/invented/ghost.ts',
            layer: 'services',
            certainty: 'inferred',
            description: 'Hallucinated step should be stripped',
          },
        ],
        relatedDependencies: ['file:src/routes/auth.routes.ts -> file:src/services/auth.service.ts (imports)'],
        evidenceLimitations: [],
      },
    });

    const owner = await registerUser({
      name: 'Grounded User',
      email: 'grounded@example.com',
      password: 'Password123!',
    });
    const { analysisId } = await seedRepoAndAnalysis('grounded@example.com');

    const convo = await request(app)
      .post(`/api/v1/ai/analyses/${analysisId}/conversations`)
      .set(bearer(owner.accessToken))
      .send({});
    const convoId = convo.body.data.conversation.id;

    const reply = await request(app)
      .post(`/api/v1/ai/conversations/${convoId}/messages`)
      .set(bearer(owner.accessToken))
      .send({ question: 'Explain the complete auth login flow' });

    expect(reply.status).toBe(201);
    const assistant = reply.body.data.assistantMessage;
    expect(assistant.aiUsed).toBe(true);
    expect(assistant.citations).toHaveLength(1);
    expect(assistant.citations[0].nodeKey).toBe('sym:src/services/auth.service.ts#loginUser');
    expect(assistant.citations[0].startLine).toBe(20);
    expect(assistant.executionFlow).toHaveLength(1);
    expect(assistant.executionFlow[0].path).toBe('src/routes/auth.routes.ts');

    const usage = await AiUsage.findOne({ kind: 'chat' }).lean();
    expect(usage?.inputTokens).toBe(120);
    expect(usage?.outputTokens).toBe(80);
  });

  it('reports insufficientEvidence without calling Claude when nothing matches', async () => {
    const spy = vi.spyOn(aiClient, 'callClaudeStructured');
    vi.spyOn(aiClient, 'isAiConfigured').mockReturnValue(true);

    const owner = await registerUser({
      name: 'NoMatch User',
      email: 'nomatch@example.com',
      password: 'Password123!',
    });
    const { analysisId } = await seedRepoAndAnalysis('nomatch@example.com');

    const convo = await request(app)
      .post(`/api/v1/ai/analyses/${analysisId}/conversations`)
      .set(bearer(owner.accessToken))
      .send({});
    const convoId = convo.body.data.conversation.id;

    const reply = await request(app)
      .post(`/api/v1/ai/conversations/${convoId}/messages`)
      .set(bearer(owner.accessToken))
      .send({ question: 'Which files handle quantum payment blockchain?' });

    expect(reply.status).toBe(201);
    expect(reply.body.data.assistantMessage.insufficientEvidence).toBe(true);
    expect(reply.body.data.assistantMessage.aiUsed).toBe(false);
    expect(reply.body.data.assistantMessage.citations).toHaveLength(0);
    expect(spy).not.toHaveBeenCalled();
  });

  it('enforces monthly AI token budget on conversation messages', async () => {
    const owner = await registerUser({
      name: 'Budget User',
      email: 'budget-chat@example.com',
      password: 'Password123!',
    });
    const { userId, analysisId } = await seedRepoAndAnalysis('budget-chat@example.com');

    const convo = await request(app)
      .post(`/api/v1/ai/analyses/${analysisId}/conversations`)
      .set(bearer(owner.accessToken))
      .send({});
    const convoId = convo.body.data.conversation.id;

    await AiUsage.create({
      userId,
      analysisId,
      kind: 'chat',
      modelVersion: 'claude-sonnet-5',
      inputTokens: 250000,
      outputTokens: 0,
    });

    const blocked = await request(app)
      .post(`/api/v1/ai/conversations/${convoId}/messages`)
      .set(bearer(owner.accessToken))
      .send({ question: 'Where is database connected?' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('AI_BUDGET_EXCEEDED');
  });
});
