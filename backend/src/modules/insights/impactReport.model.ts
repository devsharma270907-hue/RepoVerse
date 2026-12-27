import { Document, Schema, model } from 'mongoose';
import type {
  ChangeType,
  ImpactSimulationResult,
} from '../../services/analyzer/impactSimulator';

/**
 * Persisted Change Impact Simulation report (Phase 3).
 * Stores derived dependency impact results only — never raw source code.
 */
export interface ImpactReportDocument extends Document {
  userId: unknown;
  repoId: unknown;
  analysisId: unknown;
  commitSha?: string;
  target: string;
  changeType: ChangeType;
  result: ImpactSimulationResult;
  isDeleted: boolean;
  createdAt: Date;
}

const impactReportSchema = new Schema<ImpactReportDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    repoId: { type: Schema.Types.ObjectId, ref: 'Repo', required: true, index: true },
    analysisId: { type: Schema.Types.ObjectId, ref: 'Analysis', required: true, index: true },
    commitSha: { type: String },
    target: { type: String, required: true },
    changeType: {
      type: String,
      required: true,
      enum: [
        'modify_signature',
        'remove_method',
        'rename_symbol',
        'change_module_interface',
        'remove_import',
        'change_class_implementation',
      ],
    },
    result: { type: Schema.Types.Mixed, required: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

impactReportSchema.index({ analysisId: 1, createdAt: -1 });

export const ImpactReport = model<ImpactReportDocument>(
  'ImpactReport',
  impactReportSchema
);
