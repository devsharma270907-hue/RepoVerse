import { Document, Schema, model } from 'mongoose';
import type { ArchitectureReport } from '../../services/analyzer/architecture';

/**
 * Cached Architectural X-Ray snapshot keyed by analysisId (and commitSha).
 * Contains strictly derived architectural metadata — never raw source code.
 */
export interface ArchitectureSnapshotDocument extends Document {
  analysisId: unknown;
  repoId: unknown;
  userId: unknown;
  commitSha?: string;
  version: number;
  report: ArchitectureReport;
  createdAt: Date;
}

const architectureSnapshotSchema = new Schema<ArchitectureSnapshotDocument>(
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

export const ArchitectureSnapshot = model<ArchitectureSnapshotDocument>(
  'ArchitectureSnapshot',
  architectureSnapshotSchema
);
