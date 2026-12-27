import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import * as fetcher from '../src/services/analyzer/fetcher';
import * as aiClient from '../src/services/ai/client';
import app from '../src/app';
import { startTestDB, stopTestDB } from './helpers/db';
import { bearer, registerUser } from './helpers/http';
import { Repo } from '../src/modules/repos/repo.model';
import { Analysis } from '../src/modules/analyses/analysis.model';
import { GraphNode } from '../src/modules/graph/graphNode.model';
import { GraphEdge } from '../src/modules/graph/graphEdge.model';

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

describe('Phase 6 — Repository Evolution Intelligence', () => {
  it('compares two repository versions across files, symbols, edges, cycles, architecture, and debt, and exports Markdown', async () => {
    const owner = await registerUser({
      name: 'Evo Owner',
      email: 'evo-owner@example.com',
      password: 'Password123!',
    });
    const stranger = await registerUser({
      name: 'Evo Stranger',
      email: 'evo-stranger@example.com',
      password: 'Password123!',
    });

    const ownerDoc = await mongoose.connection.db
      ?.collection('users')
      .findOne({ email: 'evo-owner@example.com' });
    const repo = await Repo.create({
      userId: ownerDoc!._id,
      githubOwner: 'octocat',
      githubName: 'evo-demo',
      url: 'https://github.com/octocat/evo-demo',
      branch: 'main',
    });

    const a1 = await Analysis.create({
      userId: ownerDoc!._id,
      repoId: repo._id,
      status: 'done',
      progress: 100,
      commitSha: 'aaaaaaa1111111',
      summary: {
        fileCount: 2,
        symbolCount: 1,
        cycleCount: 0,
        healthScore: 95,
        skippedLarge: 0,
        truncated: false,
        languages: [{ ext: 'ts', count: 2 }],
      },
      cycles: [],
      finishedAt: new Date(Date.now() - 120_000),
    });

    const a2 = await Analysis.create({
      userId: ownerDoc!._id,
      repoId: repo._id,
      status: 'done',
      progress: 100,
      commitSha: 'bbbbbbb2222222',
      summary: {
        fileCount: 3,
        symbolCount: 2,
        cycleCount: 1,
        healthScore: 80,
        skippedLarge: 0,
        truncated: false,
        languages: [{ ext: 'ts', count: 2 }, { ext: 'py', count: 1 }],
      },
      cycles: [
        {
          path: ['src/services/a.ts', 'src/services/b.ts'],
          length: 2,
          severity: 'low',
        },
      ],
      finishedAt: new Date(),
    });

    await GraphNode.insertMany([
      {
        analysisId: a1._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        key: 'file:src/services/a.ts',
        kind: 'file',
        path: 'src/services/a.ts',
        loc: 40,
        fanIn: 0,
        fanOut: 0,
      },
      {
        analysisId: a1._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        key: 'file:src/old.ts',
        kind: 'file',
        path: 'src/old.ts',
        loc: 20,
        fanIn: 0,
        fanOut: 0,
      },
      {
        analysisId: a1._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        key: 'sym:src/services/a.ts#run',
        kind: 'function',
        path: 'src/services/a.ts',
        name: 'run',
        loc: 1,
        endLine: 20,
        complexity: 3,
        exported: true,
        fanIn: 0,
        fanOut: 0,
      },
      // a2 nodes
      {
        analysisId: a2._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        key: 'file:src/services/a.ts',
        kind: 'file',
        path: 'src/services/a.ts',
        loc: 90,
        fanIn: 1,
        fanOut: 1,
      },
      {
        analysisId: a2._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        key: 'file:src/services/b.ts',
        kind: 'file',
        path: 'src/services/b.ts',
        loc: 50,
        fanIn: 1,
        fanOut: 1,
      },
      {
        analysisId: a2._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        key: 'file:scripts/helper.py',
        kind: 'file',
        path: 'scripts/helper.py',
        loc: 30,
        fanIn: 0,
        fanOut: 0,
      },
      {
        analysisId: a2._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        key: 'sym:src/services/a.ts#run',
        kind: 'function',
        path: 'src/services/a.ts',
        name: 'run',
        loc: 1,
        endLine: 45,
        complexity: 12,
        exported: true,
        fanIn: 0,
        fanOut: 0,
      },
      {
        analysisId: a2._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        key: 'sym:src/services/b.ts#execute',
        kind: 'function',
        path: 'src/services/b.ts',
        name: 'execute',
        loc: 1,
        endLine: 20,
        complexity: 4,
        exported: true,
        fanIn: 0,
        fanOut: 0,
      },
    ]);

    await GraphEdge.insertMany([
      {
        analysisId: a2._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        from: 'file:src/services/a.ts',
        to: 'file:src/services/b.ts',
        kind: 'imports',
      },
      {
        analysisId: a2._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        from: 'file:src/services/b.ts',
        to: 'file:src/services/a.ts',
        kind: 'imports',
      },
    ]);

    const id1 = String(a1._id);
    const id2 = String(a2._id);

    // Cross-user compare → 404
    const forbidden = await request(app)
      .get(`/api/v1/evolution/compare/${id1}/${id2}`)
      .set(bearer(stranger.accessToken));
    expect(forbidden.status).toBe(404);

    // Full comparison
    const cmp = await request(app)
      .get(`/api/v1/evolution/compare/${id1}/${id2}`)
      .set(bearer(owner.accessToken));
    expect(cmp.status).toBe(200);
    expect(cmp.body.data.files.added).toContain('src/services/b.ts');
    expect(cmp.body.data.files.removed).toContain('src/old.ts');
    expect(cmp.body.data.symbols.added.map((s: { name: string }) => s.name)).toContain('execute');
    expect(cmp.body.data.symbols.modified.length).toBe(1);
    expect(cmp.body.data.dependencies.addedEdges).toHaveLength(2);
    expect(cmp.body.data.cycles.newCycles).toHaveLength(1);
    expect(cmp.body.data.health.languageDeltas).toEqual(
      expect.arrayContaining([{ ext: 'py', delta: 1 }])
    );

    // Architecture evolution slice
    const archEvo = await request(app)
      .get(`/api/v1/evolution/compare/${id1}/${id2}/architecture`)
      .set(bearer(owner.accessToken));
    expect(archEvo.status).toBe(200);
    expect(archEvo.body.data.architecture.newModules.length).toBeGreaterThanOrEqual(1);

    // Markdown export
    const md = await request(app)
      .get(`/api/v1/evolution/compare/${id1}/${id2}/export?format=markdown`)
      .set(bearer(owner.accessToken));
    expect(md.status).toBe(200);
    expect(md.headers['content-type']).toMatch(/text\/markdown/);
    expect(md.text).toContain('# RepoVerse Repository Evolution Report');

    // History timeline
    const history = await request(app)
      .get(`/api/v1/evolution/repos/${String(repo._id)}/history`)
      .set(bearer(owner.accessToken));
    expect(history.status).toBe(200);
    expect(history.body.data.completeness).toBe('multi_snapshot');
    expect(history.body.data.count).toBe(2);
  });

  it('retrieves commits, validates SHAs, analyzes commit impact, and supports grounded AI explanation', async () => {
    vi.spyOn(fetcher, 'fetchCommitHistory').mockResolvedValue([
      {
        sha: 'deadbeef1234567',
        message: 'feat: update service a',
        authorName: 'Ada',
        authorEmail: 'ada@example.com',
        authoredAt: '2026-12-27T10:00:00Z',
        htmlUrl: 'https://github.com/octocat/evo-demo/commit/deadbeef1234567',
      },
    ]);
    vi.spyOn(fetcher, 'fetchCommitDetail').mockResolvedValue({
      sha: 'deadbeef1234567',
      message: 'feat: update service a',
      authorName: 'Ada',
      authorEmail: 'ada@example.com',
      authoredAt: '2026-12-27T10:00:00Z',
      htmlUrl: 'https://github.com/octocat/evo-demo/commit/deadbeef1234567',
      parentShas: ['000000011111111'],
      stats: { additions: 12, deletions: 4, total: 16 },
      files: [
        { filename: 'src/services/a.ts', status: 'modified', additions: 12, deletions: 4, changes: 16 },
      ],
    });
    vi.spyOn(aiClient, 'isAiConfigured').mockReturnValue(true);
    vi.spyOn(aiClient, 'callClaudeStructured').mockResolvedValue({
      model: 'claude-sonnet-5',
      usage: { inputTokens: 80, outputTokens: 60 },
      data: {
        summary: 'Modified src/services/a.ts (+12/-4).',
        architecturalImpact: 'Affects services layer.',
        couplingAssessment: 'No new edges observed in diff summary.',
        verificationSuggestions: ['Run unit tests for src/services/a.ts'],
        limitations: ['Based on metadata and static graph only.'],
      },
    });

    const owner = await registerUser({
      name: 'Commit Owner',
      email: 'commit-owner@example.com',
      password: 'Password123!',
    });
    const ownerDoc = await mongoose.connection.db
      ?.collection('users')
      .findOne({ email: 'commit-owner@example.com' });
    const repo = await Repo.create({
      userId: ownerDoc!._id,
      githubOwner: 'octocat',
      githubName: 'evo-demo',
      url: 'https://github.com/octocat/evo-demo',
      branch: 'main',
    });
    const analysis = await Analysis.create({
      userId: ownerDoc!._id,
      repoId: repo._id,
      status: 'done',
      progress: 100,
      commitSha: 'deadbeef1234567',
      finishedAt: new Date(),
    });
    await GraphNode.create({
      analysisId: analysis._id,
      repoId: repo._id,
      userId: ownerDoc!._id,
      key: 'file:src/services/a.ts',
      kind: 'file',
      path: 'src/services/a.ts',
      loc: 40,
      fanIn: 0,
      fanOut: 0,
    });

    const repoId = String(repo._id);

    // Invalid SHA → 400
    const badSha = await request(app)
      .get(`/api/v1/evolution/repos/${repoId}/commits/not-a-sha!`)
      .set(bearer(owner.accessToken));
    expect(badSha.status).toBe(400);

    // List commits
    const list = await request(app)
      .get(`/api/v1/evolution/repos/${repoId}/commits`)
      .set(bearer(owner.accessToken));
    expect(list.status).toBe(200);
    expect(list.body.data.commits[0].sha).toBe('deadbeef1234567');

    // Commit detail
    const detail = await request(app)
      .get(`/api/v1/evolution/repos/${repoId}/commits/deadbeef1234567`)
      .set(bearer(owner.accessToken));
    expect(detail.status).toBe(200);
    expect(detail.body.data.commit.files).toHaveLength(1);

    // Analyze commit impact + AI explanation
    const analyzed = await request(app)
      .post(`/api/v1/evolution/repos/${repoId}/commits/deadbeef1234567/analyze`)
      .set(bearer(owner.accessToken))
      .send({ explain: true });
    expect(analyzed.status).toBe(200);
    expect(analyzed.body.data.impact.regressionHotspots).toHaveLength(1);
    expect(analyzed.body.data.explanation.summary).toContain('src/services/a.ts');
  });
});
