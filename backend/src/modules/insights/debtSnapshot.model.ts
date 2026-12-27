import { Document, Schema, model } from 'mongoose';
import type { TechnicalDebtReport } from '../../services/analyzer/technicalDebt';

/**
 * Cached Technical Debt Radar snapshot keyed by analysisId.
 * Retained across analyses to enable historical debt tracking and comparisons.
 * Stores derived metrics/findings only — never raw source code.
 */
export interface DebtSnapshotDocument extends Document {
  analysisId: unknown;
  repoId: unknown;
  userId: unknown;
  commitSha?: string;
  version: number;
  report: TechnicalDebtReport;
  createdAt: Date;
}

const debtSnapshotSchema = new Schema<DebtSnapshotDocument>(
  {
    analysisId: { type: Schema.Types.ObjectId, ref: 'Analysis', required: true, unique: true },
    repoId: { type: Schema.Types.ObjectId, ref: 'Repo', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    commitSha: { type: String },
    version: { type: Number, default: 1 },
    report: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const DebtSnapshot = model<DebtSnapshotDocument>(
  'DebtSnapshot',
  debtSnapshotSchema
);
