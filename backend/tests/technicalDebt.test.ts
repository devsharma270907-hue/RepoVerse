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
import {
  analyzeTechnicalDebt,
  compareDebtReports,
} from '../src/services/analyzer/technicalDebt';
import type { BuiltGraph } from '../src/services/analyzer/graphBuilder';

function debtGraph(extraComplexity = 18): BuiltGraph {
  return {
    nodes: [
      {
        key: 'file:src/services/order.service.ts',
        kind: 'file',
        path: 'src/services/order.service.ts',
        loc: 520,
        fanIn: 12,
        fanOut: 14,
      },
      {
        key: 'sym:src/services/order.service.ts#processOrder',
        kind: 'function',
        path: 'src/services/order.service.ts',
        name: 'processOrder',
        loc: 10,
        endLine: 145,
        paramCount: 7,
        complexity: extraComplexity,
        exported: true,
        fanIn: 2,
        fanOut: 0,
      },
      {
        key: 'sym:src/services/order.service.ts#deadHelper',
        kind: 'function',
        path: 'src/services/order.service.ts',
        name: 'deadHelper',
        loc: 160,
        endLine: 175,
        paramCount: 1,
        complexity: 2,
        exported: false,
        fanIn: 0,
        fanOut: 0,
      },
      {
        key: 'file:src/utils/dup.ts',
        kind: 'file',
        path: 'src/utils/dup.ts',
        loc: 40,
        fanIn: 0,
        fanOut: 0,
      },
      {
        key: 'sym:src/utils/dup.ts#processOrder',
        kind: 'function',
        path: 'src/utils/dup.ts',
        name: 'processOrder',
        loc: 1,
        endLine: 25,
        paramCount: 7,
        complexity: 3,
        exported: true,
        fanIn: 0,
        fanOut: 0,
      },
    ],
    edges: [],
    cycles: [
      {
        path: ['src/services/order.service.ts', 'src/utils/dup.ts'],
        length: 2,
        severity: 'low',
        breakPoint: { from: 'src/utils/dup.ts', to: 'src/services/order.service.ts' },
      },
    ],
  };
}

describe('Technical Debt Radar unit engine', () => {
  it('detects complexity, size, params, coupling, dead code, duplication, and cycles with stable fingerprints', () => {
    const r1 = analyzeTechnicalDebt(debtGraph(18));
    const r2 = analyzeTechnicalDebt(debtGraph(18));

    expect(r1.findingCount).toBeGreaterThanOrEqual(6);
    expect(r1.totalDebtScore).toBeGreaterThan(0);
    expect(r1.repoHealthScore).toBeLessThan(100);
    expect(r1.disclaimer).toMatch(/not confirmed defects/i);

    const codes = new Set(r1.findings.map((f) => f.code));
    expect(codes.has('HIGH_COMPLEXITY')).toBe(true);
    expect(codes.has('LONG_FUNCTION')).toBe(true);
    expect(codes.has('LARGE_FILE')).toBe(true);
    expect(codes.has('TOO_MANY_PARAMS')).toBe(true);
    expect(codes.has('HIGH_FAN_OUT')).toBe(true);
    expect(codes.has('HIGH_FAN_IN')).toBe(true);
    expect(codes.has('DEAD_SYMBOL_CANDIDATE')).toBe(true);
    expect(codes.has('DUPLICATE_SYMBOL_PATTERN')).toBe(true);
    expect(codes.has('CIRCULAR_DEPENDENCY')).toBe(true);

    // Fingerprints are deterministic across runs
    expect(r1.findings.map((f) => f.id)).toEqual(r2.findings.map((f) => f.id));
  });

  it('compares historical reports for new, resolved, persistent, and severity changes', () => {
    const base = analyzeTechnicalDebt(debtGraph(12)); // medium complexity
    const head = analyzeTechnicalDebt(debtGraph(25)); // critical complexity

    const diff = compareDebtReports('base', base, 'head', head);
    expect(diff.summary.persistentCount).toBeGreaterThan(0);
    expect(diff.summary.increasedCount).toBeGreaterThanOrEqual(1);
    expect(diff.increasedSeverity[0]?.previousSeverity).toBe('medium');
    expect(diff.increasedSeverity[0]?.finding.severity).toBe('critical');
    expect(diff.debtDelta).toBeGreaterThan(0);
  });
});

describe('Technical Debt Radar API endpoints', () => {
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

  it('serves overview, filtered/paginated findings, detail, hotspots, report export, compare, AI remediation, and ownership isolation', async () => {
    vi.spyOn(aiClient, 'callClaudeStructured').mockResolvedValue({
      model: 'claude-sonnet-5',
      usage: { inputTokens: 90, outputTokens: 70 },
      data: {
        explanation: 'processOrder has many branching paths.',
        suggestedSteps: ['Extract validation helper', 'Use early returns'],
        tradeOffs: ['More small helper functions to navigate'],
        disclaimer: 'Suggestions only — no repository changes have been applied.',
      },
    });

    const owner = await registerUser({
      name: 'Debt Owner',
      email: 'debt-owner@example.com',
      password: 'Password123!',
    });
    const stranger = await registerUser({
      name: 'Debt Stranger',
      email: 'debt-stranger@example.com',
      password: 'Password123!',
    });

    const ownerDoc = await mongoose.connection.db
      ?.collection('users')
      .findOne({ email: 'debt-owner@example.com' });
    const repo = await Repo.create({
      userId: ownerDoc!._id,
      githubOwner: 'octocat',
      githubName: 'debt-demo',
      url: 'https://github.com/octocat/debt-demo',
      branch: 'main',
    });

    const a1 = await Analysis.create({
      userId: ownerDoc!._id,
      repoId: repo._id,
      status: 'done',
      progress: 100,
      commitSha: '1111111',
      finishedAt: new Date(Date.now() - 60_000),
    });
    const a2 = await Analysis.create({
      userId: ownerDoc!._id,
      repoId: repo._id,
      status: 'done',
      progress: 100,
      commitSha: '2222222',
      finishedAt: new Date(),
    });

    const g1 = debtGraph(12);
    const g2 = debtGraph(24);
    await GraphNode.insertMany(
      g1.nodes.map((n) => ({ analysisId: a1._id, repoId: repo._id, userId: ownerDoc!._id, ...n }))
    );
    await GraphNode.insertMany(
      g2.nodes.map((n) => ({ analysisId: a2._id, repoId: repo._id, userId: ownerDoc!._id, ...n }))
    );
    await GraphEdge.insertMany([]);

    const id1 = String(a1._id);
    const id2 = String(a2._id);

    // Cross-user → 404
    const forbidden = await request(app)
      .get(`/api/v1/insights/${id2}/debt`)
      .set(bearer(stranger.accessToken));
    expect(forbidden.status).toBe(404);

    // Overview
    const overview = await request(app)
      .get(`/api/v1/insights/${id2}/debt`)
      .set(bearer(owner.accessToken));
    expect(overview.status).toBe(200);
    expect(overview.body.data.findingCount).toBeGreaterThan(0);

    // Filtered + paginated findings
    const findings = await request(app)
      .get(`/api/v1/insights/${id2}/debt/findings?category=complexity&page=1&limit=5`)
      .set(bearer(owner.accessToken));
    expect(findings.status).toBe(200);
    expect(findings.body.data.length).toBeGreaterThanOrEqual(1);
    const findingId = findings.body.data[0].id;

    // Detail
    const detail = await request(app)
      .get(`/api/v1/insights/${id2}/debt/findings/${findingId}`)
      .set(bearer(owner.accessToken));
    expect(detail.status).toBe(200);
    expect(detail.body.data.finding.id).toBe(findingId);

    // Distributions & hotspots
    const dist = await request(app)
      .get(`/api/v1/insights/${id2}/debt/distributions`)
      .set(bearer(owner.accessToken));
    expect(dist.status).toBe(200);

    const hotspots = await request(app)
      .get(`/api/v1/insights/${id2}/debt/hotspots`)
      .set(bearer(owner.accessToken));
    expect(hotspots.status).toBe(200);
    expect(hotspots.body.data.count).toBeGreaterThan(0);

    // Markdown report export
    const md = await request(app)
      .get(`/api/v1/insights/${id2}/debt/report?format=markdown`)
      .set(bearer(owner.accessToken));
    expect(md.status).toBe(200);
    expect(md.headers['content-type']).toMatch(/text\/markdown/);
    expect(md.text).toContain('# RepoVerse Technical Debt Radar Report');

    // Historical compare
    const cmp = await request(app)
      .get(`/api/v1/insights/${id1}/debt/compare/${id2}`)
      .set(bearer(owner.accessToken));
    expect(cmp.status).toBe(200);
    expect(cmp.body.data.summary.increasedCount).toBeGreaterThanOrEqual(1);

    // AI remediation
    const rem = await request(app)
      .post(`/api/v1/insights/${id2}/debt/findings/${findingId}/remediate`)
      .set(bearer(owner.accessToken));
    expect(rem.status).toBe(200);
    expect(rem.body.data.applied).toBe(false);
    expect(rem.body.data.remediation.suggestedSteps.length).toBeGreaterThan(0);
  });
});
