import {
  ACTIVE_STATUSES,
  Analysis,
  AnalysisDocument,
  TERMINAL_STATUSES,
} from './analysis.model';
import { RepoDocument } from '../repos/repo.model';
import { GraphNode } from '../graph/graphNode.model';
import { GraphEdge } from '../graph/graphEdge.model';
import { FileSnapshot } from '../graph/fileSnapshot.model';
import { FileEmbedding } from '../graph/fileEmbedding.model';
import { ArchitectureSnapshot } from '../architecture/architectureSnapshot.model';
import { ImpactReport } from '../insights/impactReport.model';
import { DebtSnapshot } from '../insights/debtSnapshot.model';
import { cancelAnalysis, enqueueAnalysis } from '../../services/analyzer/queue';
import { runAnalysis } from '../../services/analyzer/pipeline';
import { publishAnalysisUpdate } from '../../socket';
import { recordAnalysisMetric } from '../../utils/metrics';
import { assertOwnership } from '../../utils/ownershipCheck';
import { AppError } from '../../utils/appError';
import { env } from '../../config/env';

export function isAnalysisActive(analysis: AnalysisDocument): boolean {
  return ACTIVE_STATUSES.includes(analysis.status);
}

/** Removes partial derived records for a failed or cancelled analysis. */
export async function cleanupAnalysisArtifacts(analysisId: unknown): Promise<void> {
  await Promise.all([
    GraphNode.deleteMany({ analysisId }),
    GraphEdge.deleteMany({ analysisId }),
    FileSnapshot.deleteMany({ analysisId }),
    FileEmbedding.deleteMany({ analysisId }),
    ArchitectureSnapshot.deleteMany({ analysisId }),
    ImpactReport.deleteMany({ analysisId }),
    DebtSnapshot.deleteMany({ analysisId }),
  ]);
}

/**
 * Creates an analysis record and schedules the pipeline run.
 * Enforces the per-repo 1-active rule (plus DB partial unique index) and the
 * per-user queue cap server-side (PRD §10.4 / §12).
 */
export async function startAnalysisForRepo(
  repo: RepoDocument
): Promise<AnalysisDocument> {
  const active = await Analysis.findOne({
    repoId: repo._id,
    userId: repo.userId,
    isDeleted: false,
    status: { $in: ACTIVE_STATUSES },
  }).lean();

  if (active) {
    throw new AppError(
      409,
      'ANALYSIS_IN_PROGRESS',
      'An analysis is already running for this repository'
    );
  }

  // Per-user queue ceiling — a user cannot monopolize the global worker
  // queue by registering many repositories at once (PRD §10.4).
  const activeForUser = await Analysis.countDocuments({
    userId: repo.userId,
    isDeleted: false,
    status: { $in: ACTIVE_STATUSES },
  });

  if (activeForUser >= env.ANALYSIS_MAX_QUEUED_PER_USER) {
    throw new AppError(
      429,
      'ANALYSIS_LIMIT_EXCEEDED',
      `You already have ${activeForUser} analyses queued or running — wait for one to finish before starting another`
    );
  }

  let analysis: AnalysisDocument;
  try {
    analysis = await Analysis.create({
      userId: repo.userId,
      repoId: repo._id,
      status: 'queued',
      progress: 0,
      attempts: 0,
    });
  } catch (err) {
    const known = err as { code?: unknown };
    if (known?.code === 11000) {
      throw new AppError(
        409,
        'ANALYSIS_IN_PROGRESS',
        'An analysis is already running for this repository'
      );
    }
    throw err;
  }

  recordAnalysisMetric('queued');
  const analysisId = String(analysis._id);
  const userId = String(repo.userId);
  enqueueAnalysis(userId, () => runAnalysis(analysisId), analysisId);

  return analysis;
}

/**
 * Cancels an active analysis owned by `userId`. Drops it from the queue if
 * pending, flags it if in-flight, and transitions atomically to `cancelled`.
 */
export async function cancelAnalysisForUser(
  userId: string,
  analysisId: string
): Promise<AnalysisDocument> {
  const analysis = await assertOwnership(Analysis, analysisId, userId);

  if (TERMINAL_STATUSES.includes(analysis.status)) {
    throw new AppError(
      409,
      'ANALYSIS_NOT_ACTIVE',
      `Analysis is already '${analysis.status}' and cannot be cancelled`
    );
  }

  cancelAnalysis(analysisId);
  const now = new Date();

  const updated = await Analysis.findOneAndUpdate(
    {
      _id: analysis._id,
      userId,
      status: { $in: ACTIVE_STATUSES },
    },
    {
      $set: {
        status: 'cancelled',
        progress: 100,
        failureCategory: 'cancelled',
        error: {
          code: 'ANALYSIS_CANCELLED',
          message: 'Analysis was cancelled by user',
        },
        cancelledAt: now,
        finishedAt: now,
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new AppError(
      409,
      'ANALYSIS_NOT_ACTIVE',
      'Analysis already finished before cancellation could be applied'
    );
  }

  recordAnalysisMetric('cancelled');
  await cleanupAnalysisArtifacts(updated._id);

  publishAnalysisUpdate(userId, {
    analysisId,
    repoId: String(updated.repoId),
    status: 'cancelled',
    progress: 100,
    error: {
      code: 'ANALYSIS_CANCELLED',
      message: 'Analysis was cancelled by user',
    },
  });

  return updated;
}
