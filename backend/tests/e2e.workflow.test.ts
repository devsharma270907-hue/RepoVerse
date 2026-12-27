import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import path from 'path';
import * as fetcher from '../src/services/analyzer/fetcher';
import * as aiClient from '../src/services/ai/client';
import app from '../src/app';
import { startTestDB, stopTestDB } from './helpers/db';
import { bearer, registerUser, waitForAnalysis } from './helpers/http';
import { ArchitectureSnapshot } from '../src/modules/architecture/architectureSnapshot.model';
import { DebtSnapshot } from '../src/modules/insights/debtSnapshot.model';
import { ImpactReport } from '../src/modules/insights/impactReport.model';
import { Conversation } from '../src/modules/ai/conversation.model';
import { ConversationMessage } from '../src/modules/ai/conversationMessage.model';
import { resetQueueForTests } from '../src/services/analyzer/queue';

const SAMPLE_PROJECT = path.resolve(__dirname, 'fixtures/sample-project');

beforeAll(async () => {
  await startTestDB();
});

afterAll(async () => {
  await stopTestDB();
});

beforeEach(async () => {
  vi.restoreAllMocks();
  resetQueueForTests();
  await mongoose.connection.db?.dropDatabase();
});

describe('Phase 7 — End-to-End Backend Workflow', () => {
  it('runs register → ingest → analyze → graph → X-Ray → impact simulator → debt radar → ask codebase → evolution → report → GDPR delete', async () => {
    vi.spyOn(fetcher, 'fetchRepoMeta').mockResolvedValue({
      owner: 'octocat',
      name: 'e2e-sample',
      fullName: 'octocat/e2e-sample',
      defaultBranch: 'main',
      sizeKb: 100,
      isPrivate: false,
    });
    vi.spyOn(fetcher, 'cloneRepo').mockImplementation(async () => {
      const fs = await import('fs');
      const os = await import('os');
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rv-e2e-'));
      fs.cpSync(SAMPLE_PROJECT, tmp, { recursive: true });
      return { dir: tmp, commitSha: '1234567890abcdef' };
    });

    // 1. Register user
    const user = await registerUser({
      name: 'E2E User',
      email: 'e2e@example.com',
      password: 'Password123!',
    });

    // 2. Register repo & run analysis pipeline
    const reg = await request(app)
      .post('/api/v1/repos')
      .set(bearer(user.accessToken))
      .send({ url: 'https://github.com/octocat/e2e-sample' });
    expect(reg.status).toBe(202);
    const repoId = reg.body.data.repoId;
    const analysisId = reg.body.data.analysisId;

    const done = await waitForAnalysis(analysisId, user.accessToken);
    expect(done.status).toBe('done');

    // 3. Graph API
    const graph = await request(app)
      .get(`/api/v1/graph/${analysisId}?level=symbol`)
      .set(bearer(user.accessToken));
    expect(graph.status).toBe(200);
    expect(graph.body.data.nodes.length).toBeGreaterThan(0);

    // 4. Architectural X-Ray
    const arch = await request(app)
      .get(`/api/v1/insights/${analysisId}/architecture`)
      .set(bearer(user.accessToken));
    expect(arch.status).toBe(200);
    expect(arch.body.data.primaryPattern).toBeTruthy();

    // 5. Change Impact Simulator
    const sim = await request(app)
      .post(`/api/v1/insights/${analysisId}/impact/simulate`)
      .set(bearer(user.accessToken))
      .send({ target: 'index.ts', changeType: 'modify_signature' });
    expect(sim.status).toBe(201);
    expect(sim.body.data.risk.score).toBeGreaterThanOrEqual(0);

    // 6. Technical Debt Radar
    const debt = await request(app)
      .get(`/api/v1/insights/${analysisId}/debt`)
      .set(bearer(user.accessToken));
    expect(debt.status).toBe(200);
    expect(typeof debt.body.data.totalDebtScore).toBe('number');

    // 7. Ask Your Codebase (create conversation + grounded evidence reply without live LLM call)
    vi.spyOn(aiClient, 'isAiConfigured').mockReturnValue(false);
    const convo = await request(app)
      .post(`/api/v1/ai/analyses/${analysisId}/conversations`)
      .set(bearer(user.accessToken))
      .send({ title: 'E2E flow' });
    expect(convo.status).toBe(201);
    const convoId = convo.body.data.conversation.id;

    const msg = await request(app)
      .post(`/api/v1/ai/conversations/${convoId}/messages`)
      .set(bearer(user.accessToken))
      .send({ question: 'How is index structured?' });
    expect(msg.status).toBe(201);
    expect(msg.body.data.assistantMessage.citations).toBeDefined();

    // 8. Repository Evolution history
    const hist = await request(app)
      .get(`/api/v1/evolution/repos/${repoId}/history`)
      .set(bearer(user.accessToken));
    expect(hist.status).toBe(200);
    expect(hist.body.data.completeness).toBe('single_snapshot');
    expect(hist.body.data.count).toBe(1);

    // 9. Analysis report export (Markdown)
    const report = await request(app)
      .get(`/api/v1/analyses/${analysisId}/report?format=markdown`)
      .set(bearer(user.accessToken));
    expect(report.status).toBe(200);
    expect(report.headers['content-type']).toMatch(/text\/markdown/);

    // 10. GDPR account deletion cascades across ALL new collections
    const del = await request(app)
      .delete('/api/v1/users/me')
      .set(bearer(user.accessToken))
      .send({ confirmation: 'DELETE MY ACCOUNT' });
    expect(del.status).toBe(200);

    expect(await ArchitectureSnapshot.countDocuments({})).toBe(0);
    expect(await DebtSnapshot.countDocuments({})).toBe(0);
    expect(await ImpactReport.countDocuments({})).toBe(0);
    expect(await Conversation.countDocuments({})).toBe(0);
    expect(await ConversationMessage.countDocuments({})).toBe(0);
  });
});
