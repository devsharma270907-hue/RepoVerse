import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app';
import { startTestDB, stopTestDB } from './helpers/db';
import { bearer, registerUser } from './helpers/http';
import { Repo } from '../src/modules/repos/repo.model';
import { Analysis } from '../src/modules/analyses/analysis.model';
import { GraphNode } from '../src/modules/graph/graphNode.model';
import { GraphEdge } from '../src/modules/graph/graphEdge.model';
import { simulateChangeImpact } from '../src/services/analyzer/impactSimulator';
import type { BuiltGraph } from '../src/services/analyzer/graphBuilder';

function buildChainGraph(): BuiltGraph {
  return {
    nodes: [
      { key: 'file:src/db/user.model.ts', kind: 'file', path: 'src/db/user.model.ts', loc: 40, fanIn: 1, fanOut: 0 },
      { key: 'file:src/services/user.service.ts', kind: 'file', path: 'src/services/user.service.ts', loc: 60, fanIn: 1, fanOut: 1 },
      { key: 'file:src/controllers/user.controller.ts', kind: 'file', path: 'src/controllers/user.controller.ts', loc: 50, fanIn: 1, fanOut: 1 },
      { key: 'file:src/routes/user.routes.ts', kind: 'file', path: 'src/routes/user.routes.ts', loc: 30, fanIn: 1, fanOut: 1 },
      { key: 'file:src/app.ts', kind: 'file', path: 'src/app.ts', loc: 40, fanIn: 0, fanOut: 1 },
      { key: 'sym:src/db/user.model.ts#UserBase', kind: 'class', path: 'src/db/user.model.ts', name: 'UserBase', loc: 1, fanIn: 1, fanOut: 0 },
      { key: 'sym:src/services/user.service.ts#UserService', kind: 'class', path: 'src/services/user.service.ts', name: 'UserService', loc: 1, fanIn: 0, fanOut: 1 },
      { key: 'sym:src/services/user.service.ts#findUser', kind: 'function', path: 'src/services/user.service.ts', name: 'findUser', loc: 10, fanIn: 1, fanOut: 0 },
      { key: 'sym:src/controllers/user.controller.ts#getUser', kind: 'function', path: 'src/controllers/user.controller.ts', name: 'getUser', loc: 5, fanIn: 0, fanOut: 1 },
    ],
    edges: [
      { from: 'file:src/services/user.service.ts', to: 'file:src/db/user.model.ts', kind: 'imports' },
      { from: 'file:src/controllers/user.controller.ts', to: 'file:src/services/user.service.ts', kind: 'imports' },
      { from: 'file:src/routes/user.routes.ts', to: 'file:src/controllers/user.controller.ts', kind: 'imports' },
      { from: 'file:src/app.ts', to: 'file:src/routes/user.routes.ts', kind: 'imports' },
      { from: 'sym:src/controllers/user.controller.ts#getUser', to: 'sym:src/services/user.service.ts#findUser', kind: 'calls' },
      { from: 'sym:src/services/user.service.ts#UserService', to: 'sym:src/db/user.model.ts#UserBase', kind: 'extends' },
    ],
    cycles: [],
  };
}

describe('Change Impact Simulator unit engine', () => {
  it('traces deep dependency chains across layers with confirmed vs inferred distinction', () => {
    const res = simulateChangeImpact(buildChainGraph(), [], {
      target: 'src/db/user.model.ts',
      changeType: 'change_module_interface',
    });

    expect(res.target.scope).toBe('file');
    expect(res.target.layer).toBe('database');
    expect(res.summary.directDependents).toBe(1);
    expect(res.summary.transitiveDependents).toBe(3);
    expect(res.summary.confirmedCount).toBe(4);
    expect(res.summary.maxDepth).toBe(4);
    expect(res.affectedLayers).toEqual(
      expect.arrayContaining(['services', 'controllers', 'api', 'backend'])
    );
    expect(res.risk.score).toBeGreaterThanOrEqual(50);
    expect(res.disclaimer).toMatch(/not a probability of failure/i);
  });

  it('tracks symbol callers (inferred) and class inheritance (extends)', () => {
    const symRes = simulateChangeImpact(buildChainGraph(), [], {
      target: 'sym:src/services/user.service.ts#findUser',
      changeType: 'modify_signature',
    });
    expect(symRes.target.scope).toBe('symbol');
    expect(symRes.relationships.callers).toContain(
      'sym:src/controllers/user.controller.ts#getUser'
    );
    expect(symRes.summary.inferredCount).toBeGreaterThanOrEqual(1);
    expect(symRes.uncertainRelationships.length).toBeGreaterThanOrEqual(1);

    const clsRes = simulateChangeImpact(buildChainGraph(), [], {
      target: 'sym:src/db/user.model.ts#UserBase',
      changeType: 'remove_method',
    });
    expect(clsRes.target.scope).toBe('class');
    expect(clsRes.relationships.subclasses).toContain(
      'sym:src/services/user.service.ts#UserService'
    );
  });

  it('handles circular dependencies, high fan-in, and unresolved targets safely', () => {
    const cyclic: BuiltGraph = {
      nodes: [
        { key: 'file:a.ts', kind: 'file', path: 'a.ts', loc: 20, fanIn: 1, fanOut: 1 },
        { key: 'file:b.ts', kind: 'file', path: 'b.ts', loc: 20, fanIn: 1, fanOut: 1 },
      ],
      edges: [
        { from: 'file:a.ts', to: 'file:b.ts', kind: 'imports' },
        { from: 'file:b.ts', to: 'file:a.ts', kind: 'imports' },
      ],
      cycles: [{ path: ['a.ts', 'b.ts'], length: 2, severity: 'low' }],
    };

    const cycRes = simulateChangeImpact(cyclic, cyclic.cycles, {
      target: 'a.ts',
      changeType: 'rename_symbol',
    });
    expect(cycRes.target.inCycle).toBe(true);
    expect(cycRes.risk.reasons.some((r) => /circular/i.test(r))).toBe(true);

    const missing = simulateChangeImpact(cyclic, [], {
      target: 'sym:missing.ts#ghost',
      changeType: 'modify_signature',
    });
    expect(missing.target.resolvedKeys).toHaveLength(0);
    expect(missing.risk.score).toBeLessThanOrEqual(25);
    expect(missing.risk.parsingConfidence).toBeLessThan(0.3);
    expect(missing.uncertainRelationships.length).toBeGreaterThanOrEqual(1);
  });
});

describe('Change Impact Simulator API endpoints', () => {
  beforeAll(async () => {
    await startTestDB();
  });

  afterAll(async () => {
    await stopTestDB();
  });

  beforeEach(async () => {
    await mongoose.connection.db?.dropDatabase();
  });

  it('simulates, explores, lists, retrieves, exports reports, validates input, and enforces ownership', async () => {
    const owner = await registerUser({
      name: 'Impact Owner',
      email: 'impact-owner@example.com',
      password: 'Password123!',
    });
    const stranger = await registerUser({
      name: 'Impact Stranger',
      email: 'impact-stranger@example.com',
      password: 'Password123!',
    });

    const ownerDoc = await mongoose.connection.db
      ?.collection('users')
      .findOne({ email: 'impact-owner@example.com' });
    const repo = await Repo.create({
      userId: ownerDoc!._id,
      githubOwner: 'octocat',
      githubName: 'impact-demo',
      url: 'https://github.com/octocat/impact-demo',
      branch: 'main',
    });
    const analysis = await Analysis.create({
      userId: ownerDoc!._id,
      repoId: repo._id,
      status: 'done',
      progress: 100,
      commitSha: 'deadbeef',
      finishedAt: new Date(),
    });

    const graph = buildChainGraph();
    await GraphNode.insertMany(
      graph.nodes.map((n) => ({
        analysisId: analysis._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        ...n,
      }))
    );
    await GraphEdge.insertMany(
      graph.edges.map((e) => ({
        analysisId: analysis._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        ...e,
      }))
    );

    const id = String(analysis._id);

    // Invalid changeType → 400
    const bad = await request(app)
      .post(`/api/v1/insights/${id}/impact/simulate`)
      .set(bearer(owner.accessToken))
      .send({ target: 'src/db/user.model.ts', changeType: 'magic_change' });
    expect(bad.status).toBe(400);

    // Simulate
    const sim = await request(app)
      .post(`/api/v1/insights/${id}/impact/simulate`)
      .set(bearer(owner.accessToken))
      .send({ target: 'src/db/user.model.ts', changeType: 'modify_signature' });
    expect(sim.status).toBe(201);
    expect(sim.body.data.reportId).toBeTruthy();
    const reportId = sim.body.data.reportId;

    // Cross-user report access → 404
    const cross = await request(app)
      .get(`/api/v1/insights/${id}/impact/reports/${reportId}`)
      .set(bearer(stranger.accessToken));
    expect(cross.status).toBe(404);

    // Explore
    const explore = await request(app)
      .get(`/api/v1/insights/${id}/impact/explore?target=src/services/user.service.ts`)
      .set(bearer(owner.accessToken));
    expect(explore.status).toBe(200);
    expect(explore.body.data.relationships.importedBy).toContain(
      'file:src/controllers/user.controller.ts'
    );

    // List & get
    const list = await request(app)
      .get(`/api/v1/insights/${id}/impact/reports`)
      .set(bearer(owner.accessToken));
    expect(list.status).toBe(200);
    expect(list.body.data.count).toBe(1);

    const got = await request(app)
      .get(`/api/v1/insights/${id}/impact/reports/${reportId}`)
      .set(bearer(owner.accessToken));
    expect(got.status).toBe(200);
    expect(got.body.data.target.primaryPath).toBe('src/db/user.model.ts');

    // Export Markdown
    const md = await request(app)
      .get(`/api/v1/insights/${id}/impact/reports/${reportId}/export?format=markdown`)
      .set(bearer(owner.accessToken));
    expect(md.status).toBe(200);
    expect(md.headers['content-type']).toMatch(/text\/markdown/);
    expect(md.text).toContain('# RepoVerse Change Impact Report');
  });
});
