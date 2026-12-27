import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app';
import { startTestDB, stopTestDB } from './helpers/db';
import { bearer, registerUser } from './helpers/http';
import { Analysis } from '../src/modules/analyses/analysis.model';
import { Repo } from '../src/modules/repos/repo.model';
import { GraphNode } from '../src/modules/graph/graphNode.model';
import { sweepStaleAnalyses } from '../src/jobs/staleAnalyses';
import { detectCycles } from '../src/services/analyzer/graphBuilder';
import { classifyFailure } from '../src/services/analyzer/pipeline';
import { resetQueueForTests } from '../src/services/analyzer/queue';

beforeAll(async () => {
  await startTestDB();
  await Analysis.init();
});

afterAll(async () => {
  await stopTestDB();
});

beforeEach(async () => {
  resetQueueForTests();
  await mongoose.connection.db?.dropDatabase();
  await Analysis.createIndexes();
});

describe('Phase 1 — Hardening & Observability', () => {
  it('echoes a valid X-Request-Id and generates one when missing or unsafe', async () => {
    const generated = await request(app).get('/health');
    expect(generated.status).toBe(200);
    expect(typeof generated.headers['x-request-id']).toBe('string');
    expect(generated.headers['x-request-id'].length).toBeGreaterThanOrEqual(8);

    const echoed = await request(app)
      .get('/health')
      .set('X-Request-Id', 'trace-abc-12345');
    expect(echoed.headers['x-request-id']).toBe('trace-abc-12345');

    const unsafe = await request(app)
      .get('/health')
      .set('X-Request-Id', 'bad id with spaces!');
    expect(unsafe.headers['x-request-id']).not.toBe('bad id with spaces!');
  });

  it('exposes operational metrics at GET /metrics without secrets', async () => {
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty('uptimeSeconds');
    expect(res.body.data).toHaveProperty('http.total');
    expect(res.body.data).toHaveProperty('analyses');
    expect(res.body.data).toHaveProperty('memoryMb.heapUsed');
  });

  it('immediately rejects an access token after logout (session revocation)', async () => {
    const user = await registerUser({
      name: 'Ada',
      email: 'ada-revoke@example.com',
      password: 'Password123!',
    });

    const before = await request(app)
      .get('/api/v1/users/me')
      .set(bearer(user.accessToken));
    expect(before.status).toBe(200);

    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', user.cookies);
    expect(logout.status).toBe(200);

    const after = await request(app)
      .get('/api/v1/users/me')
      .set(bearer(user.accessToken));
    expect(after.status).toBe(401);
    expect(after.body.error.code).toBe('TOKEN_INVALID');
  });

  it('cancels an active analysis, enforces ownership, and rejects cancelling terminal ones', async () => {
    const owner = await registerUser({
      name: 'Owner',
      email: 'owner-cancel@example.com',
      password: 'Password123!',
    });
    const other = await registerUser({
      name: 'Other',
      email: 'other-cancel@example.com',
      password: 'Password123!',
    });

    const ownerUser = await mongoose.connection.db
      ?.collection('users')
      .findOne({ email: 'owner-cancel@example.com' });
    const repo = await Repo.create({
      userId: ownerUser!._id,
      githubOwner: 'octocat',
      githubName: 'hello-world',
      url: 'https://github.com/octocat/hello-world',
      branch: 'main',
    });
    const analysis = await Analysis.create({
      userId: ownerUser!._id,
      repoId: repo._id,
      status: 'queued',
      progress: 0,
    });
    await GraphNode.create({
      analysisId: analysis._id,
      repoId: repo._id,
      userId: ownerUser!._id,
      key: 'file:src/index.ts',
      kind: 'file',
      path: 'src/index.ts',
      fanIn: 0,
      fanOut: 0,
    });

    // Cross-user cancel → 404 (never 403)
    const crossUser = await request(app)
      .post(`/api/v1/analyses/${String(analysis._id)}/cancel`)
      .set(bearer(other.accessToken));
    expect(crossUser.status).toBe(404);

    // Owner cancels → 200 cancelled + partial artifacts removed
    const cancelled = await request(app)
      .post(`/api/v1/analyses/${String(analysis._id)}/cancel`)
      .set(bearer(owner.accessToken));
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.analysis.status).toBe('cancelled');
    expect(cancelled.body.data.analysis.failureCategory).toBe('cancelled');
    expect(cancelled.body.data.analysis.cancelledAt).toBeTruthy();

    const leftoverNodes = await GraphNode.countDocuments({ analysisId: analysis._id });
    expect(leftoverNodes).toBe(0);

    // Cancelling again → 409 ANALYSIS_NOT_ACTIVE
    const repeat = await request(app)
      .post(`/api/v1/analyses/${String(analysis._id)}/cancel`)
      .set(bearer(owner.accessToken));
    expect(repeat.status).toBe(409);
    expect(repeat.body.error.code).toBe('ANALYSIS_NOT_ACTIVE');
  });

  it('prevents duplicate active analyses for the same repo at the DB level', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const repo = await Repo.create({
      userId: ownerId,
      githubOwner: 'octocat',
      githubName: 'dup-guard',
      url: 'https://github.com/octocat/dup-guard',
      branch: 'main',
    });

    await Analysis.create({
      userId: ownerId,
      repoId: repo._id,
      status: 'queued',
      progress: 0,
    });

    await expect(
      Analysis.create({
        userId: ownerId,
        repoId: repo._id,
        status: 'fetching',
        progress: 10,
      })
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('sweepStaleAnalyses cleans partial artifacts and sets timeout failureCategory', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const repo = await Repo.create({
      userId: ownerId,
      githubOwner: 'octocat',
      githubName: 'stale-cleanup',
      url: 'https://github.com/octocat/stale-cleanup',
      branch: 'main',
    });
    const oldStart = new Date(Date.now() - 10 * 60 * 1000);
    const analysis = await Analysis.create({
      userId: ownerId,
      repoId: repo._id,
      status: 'parsing',
      progress: 50,
      startedAt: oldStart,
    });
    await GraphNode.create({
      analysisId: analysis._id,
      repoId: repo._id,
      userId: ownerId,
      key: 'file:src/a.ts',
      kind: 'file',
      path: 'src/a.ts',
      fanIn: 0,
      fanOut: 0,
    });

    const swept = await sweepStaleAnalyses();
    expect(swept).toBe(1);

    const updated = await Analysis.findById(analysis._id).lean();
    expect(updated?.status).toBe('failed');
    expect(updated?.failureCategory).toBe('timeout');
    expect(await GraphNode.countDocuments({ analysisId: analysis._id })).toBe(0);
  });

  it('detectCycles weights severity by fan-in and suggests a breakPoint edge', () => {
    const cycles = detectCycles([
      {
        path: 'src/a.ts',
        hash: '1',
        loc: 10,
        imports: ['src/b.ts'],
        symbols: [],
        callNames: [],
      },
      {
        path: 'src/b.ts',
        hash: '2',
        loc: 10,
        imports: ['src/c.ts'],
        symbols: [],
        callNames: [],
      },
      {
        path: 'src/c.ts',
        hash: '3',
        loc: 10,
        imports: ['src/a.ts'],
        symbols: [],
        callNames: [],
      },
    ]);

    expect(cycles).toHaveLength(1);
    expect(cycles[0]?.length).toBe(3);
    expect(cycles[0]?.severity).toBe('medium');
    expect(cycles[0]?.breakPoint).toBeDefined();
    expect(cycles[0]?.breakPoint?.from).toBeTruthy();
    expect(cycles[0]?.breakPoint?.to).toBeTruthy();
  });

  it('classifies analysis failure codes accurately', () => {
    expect(classifyFailure('ANALYSIS_CANCELLED')).toBe('cancelled');
    expect(classifyFailure('ANALYSIS_TIMEOUT')).toBe('timeout');
    expect(classifyFailure('REPO_TOO_LARGE')).toBe('resource_limit');
    expect(classifyFailure('GITHUB_UNAVAILABLE')).toBe('github');
    expect(classifyFailure('REPO_NOT_ACCESSIBLE')).toBe('user_error');
    expect(classifyFailure('ANALYSIS_INTERNAL')).toBe('internal');
  });
});
