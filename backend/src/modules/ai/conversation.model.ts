import { Document, Schema, model } from 'mongoose';

/**
 * Repository-scoped conversational thread (Phase 4 — Ask Your Codebase).
 * Strictly isolated by userId + repoId + analysisId.
 */
export interface ConversationDocument extends Document {
  userId: unknown;
  repoId: unknown;
  analysisId: unknown;
  commitSha?: string;
  title: string;
  messageCount: number;
  lastMessageAt: Date;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const conversationSchema = new Schema<ConversationDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    repoId: { type: Schema.Types.ObjectId, ref: 'Repo', required: true, index: true },
    analysisId: { type: Schema.Types.ObjectId, ref: 'Analysis', required: true, index: true },
    commitSha: { type: String },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    messageCount: { type: Number, default: 0, min: 0 },
    lastMessageAt: { type: Date, default: () => new Date() },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

conversationSchema.index({ userId: 1, analysisId: 1, isDeleted: 1, lastMessageAt: -1 });

export const Conversation = model<ConversationDocument>(
  'Conversation',
  conversationSchema
);
