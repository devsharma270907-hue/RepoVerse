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
import { analyzeArchitecture } from '../src/services/analyzer/architecture';
import type { BuiltGraph } from '../src/services/analyzer/graphBuilder';

function makeGraph(
  files: string[],
  imports: Array<[string, string]>,
  symbols: Array<{ path: string; name: string; kind: 'function' | 'class' }> = []
): BuiltGraph {
  const nodes: BuiltGraph['nodes'] = files.map((path) => ({
    key: `file:${path}`,
    kind: 'file',
    path,
    loc: 50,
    fanIn: imports.filter(([, to]) => to === path).length,
    fanOut: imports.filter(([from]) => from === path).length,
  }));

  for (const sym of symbols) {
    nodes.push({
      key: `sym:${sym.path}#${sym.name}`,
      kind: sym.kind,
      path: sym.path,
      name: sym.name,
      loc: 10,
      exported: true,
      fanIn: 0,
      fanOut: 0,
    });
  }

  const edges: BuiltGraph['edges'] = imports.map(([from, to]) => ({
    from: `file:${from}`,
    to: `file:${to}`,
    kind: 'imports',
  }));

  return { nodes, edges, cycles: [] };
}

describe('Architectural X-Ray unit analyzer', () => {
  it('detects layered Express architecture with directional flow evidence', () => {
    const graph = makeGraph(
      [
        'src/server.ts',
        'src/app.ts',
        'src/routes/user.routes.ts',
        'src/controllers/user.controller.ts',
        'src/services/user.service.ts',
        'src/models/user.model.ts',
        'src/middleware/requireAuth.ts',
        'src/config/env.ts',
        'src/utils/logger.ts',
      ],
      [
        ['src/server.ts', 'src/app.ts'],
        ['src/app.ts', 'src/routes/user.routes.ts'],
        ['src/routes/user.routes.ts', 'src/controllers/user.controller.ts'],
        ['src/controllers/user.controller.ts', 'src/services/user.service.ts'],
        ['src/services/user.service.ts', 'src/models/user.model.ts'],
        ['src/routes/user.routes.ts', 'src/middleware/requireAuth.ts'],
        ['src/services/user.service.ts', 'src/utils/logger.ts'],
      ],
      [
        { path: 'src/server.ts', name: 'startServer', kind: 'function' },
        { path: 'src/app.ts', name: 'createApp', kind: 'function' },
      ]
    );

    const report = analyzeArchitecture(graph);
    expect(report.primaryPattern).toBe('layered');
    expect(report.patternConfidence).toBeGreaterThanOrEqual(0.6);
    expect(report.entryPoints.some((e) => e.path === 'src/server.ts')).toBe(true);
    expect(report.layers.some((l) => l.layer === 'controllers')).toBe(true);
    expect(report.layers.some((l) => l.layer === 'services')).toBe(true);
    expect(report.layers.some((l) => l.layer === 'database')).toBe(true);
    expect(report.metrics.unexpectedDependencyCount).toBe(0);
  });

  it('flags unexpected layer dependency (database → controllers) and cycles', () => {
    const graph = makeGraph(
      [
        'src/models/order.model.ts',
        'src/controllers/order.controller.ts',
        'src/services/order.service.ts',
      ],
      [
        ['src/models/order.model.ts', 'src/controllers/order.controller.ts'],
        ['src/controllers/order.controller.ts', 'src/services/order.service.ts'],
        ['src/services/order.service.ts', 'src/models/order.model.ts'],
      ]
    );

    const report = analyzeArchitecture(graph, [
      {
        path: [
          'src/models/order.model.ts',
          'src/controllers/order.controller.ts',
          'src/services/order.service.ts',
        ],
        length: 3,
        severity: 'medium',
      },
    ]);

    expect(
      report.findings.some((f) => f.code === 'UNEXPECTED_LAYER_DEPENDENCY')
    ).toBe(true);
    expect(
      report.findings.some((f) => f.code === 'CIRCULAR_ARCHITECTURE')
    ).toBe(true);
    expect(report.metrics.unexpectedDependencyCount).toBeGreaterThanOrEqual(1);
    expect(report.metrics.modularityScore).toBeLessThan(100);
  });

  it('detects component-based React frontend architecture', () => {
    const graph = makeGraph(
      [
        'src/main.tsx',
        'src/App.tsx',
        'src/components/GraphCanvas.tsx',
        'src/components/Sidebar.tsx',
        'src/pages/Dashboard.tsx',
        'src/hooks/useAuth.ts',
      ],
      [
        ['src/main.tsx', 'src/App.tsx'],
        ['src/App.tsx', 'src/pages/Dashboard.tsx'],
        ['src/pages/Dashboard.tsx', 'src/components/GraphCanvas.tsx'],
        ['src/pages/Dashboard.tsx', 'src/components/Sidebar.tsx'],
        ['src/pages/Dashboard.tsx', 'src/hooks/useAuth.ts'],
      ]
    );

    const report = analyzeArchitecture(graph);
    expect(report.primaryPattern).toBe('component_frontend');
    expect(report.patternConfidence).toBeGreaterThan(0.6);
  });

  it('detects monorepo workspace structure', () => {
    const graph = makeGraph(
      [
        'apps/web/src/App.tsx',
        'apps/api/src/server.ts',
        'packages/shared/src/types.ts',
      ],
      [
        ['apps/web/src/App.tsx', 'packages/shared/src/types.ts'],
        ['apps/api/src/server.ts', 'packages/shared/src/types.ts'],
      ]
    );

    const report = analyzeArchitecture(graph);
    expect(report.primaryPattern).toBe('monorepo');
    expect(report.modules.map((m) => m.id)).toEqual(
      expect.arrayContaining(['apps/web', 'apps/api', 'packages/shared'])
    );
  });

  it('handles Python applications and unstructured repositories gracefully', () => {
    const pyGraph = makeGraph(
      ['app/main.py', 'app/services/billing.py', 'app/models/invoice.py', 'tests/test_billing.py'],
      [
        ['app/main.py', 'app/services/billing.py'],
        ['app/services/billing.py', 'app/models/invoice.py'],
      ],
      [{ path: 'app/main.py', name: 'main', kind: 'function' }]
    );
    const pyReport = analyzeArchitecture(pyGraph);
    expect(pyReport.entryPoints.some((e) => e.path === 'app/main.py')).toBe(true);
    expect(pyReport.layers.some((l) => l.layer === 'tests')).toBe(true);

    const flatGraph = makeGraph(['foo.ts', 'bar.ts', 'baz.ts'], []);
    const flatReport = analyzeArchitecture(flatGraph);
    expect(flatReport.primaryPattern).toBe('unstructured');
    expect(flatReport.metrics.isolatedModuleCount).toBeGreaterThanOrEqual(1);
    expect(flatReport.findings.some((f) => f.code === 'ISOLATED_MODULES')).toBe(true);
  });

  it('detects modular monolith pattern across modules/*', () => {
    const graph = makeGraph(
      [
        'src/modules/auth/auth.controller.ts',
        'src/modules/users/user.service.ts',
        'src/modules/repos/repo.model.ts',
        'src/middleware/requireAuth.ts',
        'src/config/env.ts',
      ],
      [
        ['src/modules/auth/auth.controller.ts', 'src/modules/users/user.service.ts'],
        ['src/modules/users/user.service.ts', 'src/modules/repos/repo.model.ts'],
        ['src/modules/auth/auth.controller.ts', 'src/middleware/requireAuth.ts'],
      ]
    );

    const report = analyzeArchitecture(graph);
    expect(report.patterns.some((p) => p.pattern === 'modular_monolith')).toBe(true);
  });
});

describe('Architectural X-Ray API endpoints', () => {
  beforeAll(async () => {
    await startTestDB();
  });

  afterAll(async () => {
    await stopTestDB();
  });

  beforeEach(async () => {
    await mongoose.connection.db?.dropDatabase();
  });

  it('serves overview, layers, modules, detail, relationships, findings, metrics with caching and ownership isolation', async () => {
    const owner = await registerUser({
      name: 'Arch Owner',
      email: 'arch-owner@example.com',
      password: 'Password123!',
    });
    const stranger = await registerUser({
      name: 'Arch Stranger',
      email: 'arch-stranger@example.com',
      password: 'Password123!',
    });

    const ownerDoc = await mongoose.connection.db
      ?.collection('users')
      .findOne({ email: 'arch-owner@example.com' });
    const repo = await Repo.create({
      userId: ownerDoc!._id,
      githubOwner: 'octocat',
      githubName: 'arch-demo',
      url: 'https://github.com/octocat/arch-demo',
      branch: 'main',
    });
    const analysis = await Analysis.create({
      userId: ownerDoc!._id,
      repoId: repo._id,
      status: 'done',
      progress: 100,
      commitSha: 'abc1234',
      finishedAt: new Date(),
    });

    await GraphNode.insertMany([
      {
        analysisId: analysis._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        key: 'file:src/routes/user.routes.ts',
        kind: 'file',
        path: 'src/routes/user.routes.ts',
        loc: 40,
        fanIn: 0,
        fanOut: 1,
      },
      {
        analysisId: analysis._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        key: 'file:src/services/user.service.ts',
        kind: 'file',
        path: 'src/services/user.service.ts',
        loc: 80,
        fanIn: 1,
        fanOut: 0,
      },
    ]);
    await GraphEdge.insertMany([
      {
        analysisId: analysis._id,
        repoId: repo._id,
        userId: ownerDoc!._id,
        from: 'file:src/routes/user.routes.ts',
        to: 'file:src/services/user.service.ts',
        kind: 'imports',
      },
    ]);

    const id = String(analysis._id);

    // Cross-user access → 404
    const forbidden = await request(app)
      .get(`/api/v1/insights/${id}/architecture`)
      .set(bearer(stranger.accessToken));
    expect(forbidden.status).toBe(404);

    // First call computes & caches
    const first = await request(app)
      .get(`/api/v1/insights/${id}/architecture`)
      .set(bearer(owner.accessToken));
    expect(first.status).toBe(200);
    expect(first.body.data.cached).toBe(false);
    expect(first.body.data.primaryPattern).toBe('layered');

    // Second call hits cache
    const second = await request(app)
      .get(`/api/v1/insights/${id}/architecture`)
      .set(bearer(owner.accessToken));
    expect(second.status).toBe(200);
    expect(second.body.data.cached).toBe(true);

    // Sub-endpoints
    const layers = await request(app)
      .get(`/api/v1/insights/${id}/architecture/layers`)
      .set(bearer(owner.accessToken));
    expect(layers.status).toBe(200);
    expect(layers.body.data.count).toBeGreaterThanOrEqual(2);

    const modules = await request(app)
      .get(`/api/v1/insights/${id}/architecture/modules`)
      .set(bearer(owner.accessToken));
    expect(modules.status).toBe(200);
    expect(modules.body.data.count).toBe(2);

    const modDetail = await request(app)
      .get(`/api/v1/insights/${id}/architecture/module?module=src/services`)
      .set(bearer(owner.accessToken));
    expect(modDetail.status).toBe(200);
    expect(modDetail.body.data.module.primaryLayer).toBe('services');
    expect(modDetail.body.data.incoming).toHaveLength(1);

    const missingMod = await request(app)
      .get(`/api/v1/insights/${id}/architecture/module?module=src/nope`)
      .set(bearer(owner.accessToken));
    expect(missingMod.status).toBe(404);

    const rels = await request(app)
      .get(`/api/v1/insights/${id}/architecture/relationships`)
      .set(bearer(owner.accessToken));
    expect(rels.status).toBe(200);
    expect(rels.body.data.modules).toHaveLength(1);

    const findings = await request(app)
      .get(`/api/v1/insights/${id}/architecture/findings`)
      .set(bearer(owner.accessToken));
    expect(findings.status).toBe(200);

    const metrics = await request(app)
      .get(`/api/v1/insights/${id}/architecture/metrics`)
      .set(bearer(owner.accessToken));
    expect(metrics.status).toBe(200);
    expect(metrics.body.data.metrics.modularityScore).toBeGreaterThan(0);
  });
});
