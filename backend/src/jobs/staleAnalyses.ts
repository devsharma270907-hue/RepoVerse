import { env } from '../config/env';
import { logger } from '../utils/logger';
import { Analysis, TERMINAL_STATUSES } from '../modules/analyses/analysis.model';
import { cleanupAnalysisArtifacts } from '../modules/analyses/analyses.service';
import { publishAnalysisUpdate } from '../socket';
import { recordAnalysisMetric } from '../utils/metrics';
import fs from 'fs';
import path from 'path';

/**
 * Stale-analysis recovery cron (PRD §10.4 reliability guardrails).
 *
 * A crashed/restarted server leaves analyses stuck in a non-terminal state
 * forever (their in-process queue died with the process). This sweep:
 *  1. marks stale running jobs (startedAt past timeout window) or abandoned
 *     queued jobs (createdAt past 2× timeout window) as failed (ANALYSIS_TIMEOUT)
 *     and removes any partial graph artifacts,
 *  2. deletes orphaned clone workspaces older than 1 hour (belt-and-braces
 *     cleanup for workspaces whose `finally` never ran).
 */

export async function sweepStaleAnalyses(): Promise<number> {
  const runningCutoff = new Date(
    Date.now() - (env.ANALYSIS_TIMEOUT_SECONDS * 1000 + 30_000)
  );
  const queuedCutoff = new Date(
    Date.now() - (env.ANALYSIS_TIMEOUT_SECONDS * 2 * 1000 + 60_000)
  );

  const stale = await Analysis.find({
    status: { $nin: [...TERMINAL_STATUSES] },
    $or: [
      { status: { $ne: 'queued' }, startedAt: { $lt: runningCutoff } },
      { status: { $ne: 'queued' }, startedAt: { $exists: false }, createdAt: { $lt: runningCutoff } },
      { status: 'queued', createdAt: { $lt: queuedCutoff } },
    ],
  })
    .select('_id userId repoId')
    .lean();

  let swept = 0;
  for (const doc of stale) {
    const result = await Analysis.updateOne(
      { _id: doc._id, status: { $nin: [...TERMINAL_STATUSES] } },
      {
        $set: {
          status: 'failed',
          progress: 100,
          failureCategory: 'timeout',
          error: {
            code: 'ANALYSIS_TIMEOUT',
            message: 'Analysis interrupted — server restarted or timed out',
          },
          finishedAt: new Date(),
        },
      }
    );
    if (result.modifiedCount === 0) continue;
    swept++;
    recordAnalysisMetric('failed');
    await cleanupAnalysisArtifacts(doc._id);

    publishAnalysisUpdate(doc.userId, {
      analysisId: String(doc._id),
      repoId: String(doc.repoId),
      status: 'failed',
      progress: 100,
      error: {
        code: 'ANALYSIS_TIMEOUT',
        message: 'Analysis interrupted — server restarted or timed out',
      },
    });
  }

  if (swept > 0) {
    logger.warn(`Stale-analysis sweep failed ${swept} interrupted analyses`);
  }
  return swept;
}

/** Deletes clone workspaces older than 1 hour (should never happen). */
export function sweepOrphanClones(): number {
  const tmpRoot = path.resolve(env.ANALYSIS_TMP_DIR);
  if (!fs.existsSync(tmpRoot)) return 0;

  const cutoff = Date.now() - 60 * 60 * 1000;
  let removed = 0;
  for (const entry of fs.readdirSync(tmpRoot)) {
    const abs = path.join(tmpRoot, entry);
    try {
      if (fs.statSync(abs).mtimeMs < cutoff) {
        fs.rmSync(abs, { recursive: true, force: true });
        removed++;
      }
    } catch {
      // unreadable entry — leave it for the next sweep
    }
  }
  if (removed > 0) {
    logger.warn(`Sweep removed ${removed} orphaned clone workspaces`);
  }
  return removed;
}

let timer: NodeJS.Timeout | null = null;

/** Starts the recurring sweep. Call once from server bootstrap. */
export function startStaleSweepCron(intervalMs = 60_000): void {
  if (timer) return;
  timer = setInterval(() => {
    void sweepStaleAnalyses().catch((err) =>
      logger.error(
        'Stale-analysis sweep failed',
        err instanceof Error ? err : new Error(String(err))
      )
    );
    try {
      sweepOrphanClones();
    } catch (err) {
      logger.error(
        'Orphan-clone sweep failed',
        err instanceof Error ? err : new Error(String(err))
      );
    }
  }, intervalMs);
  timer.unref();
  logger.info(`Stale-analysis sweep scheduled every ${intervalMs / 1000}s`);
}

export function stopStaleSweepCron(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
