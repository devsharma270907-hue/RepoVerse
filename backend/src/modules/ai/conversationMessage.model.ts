import { Document, Schema, model } from 'mongoose';

export interface MessageCitation {
  nodeKey: string;
  path: string;
  symbol?: string;
  startLine?: number;
  endLine?: number;
  why: string;
  certainty: 'confirmed' | 'inferred';
}

export interface ExecutionFlowStep {
  step: number;
  path: string;
  symbol?: string;
  layer?: string;
  edgeKind?: string;
  certainty: 'confirmed' | 'inferred';
  description: string;
}

export interface ConversationMessageDocument extends Document {
  conversationId: unknown;
  userId: unknown;
  repoId: unknown;
  analysisId: unknown;
  role: 'user' | 'assistant';
  content: string;
  citations: MessageCitation[];
  executionFlow: ExecutionFlowStep[];
  relatedDependencies: string[];
  evidenceLimitations: string[];
  insufficientEvidence: boolean;
  aiUsed: boolean;
  semanticUsed: boolean;
  modelVersion?: string;
  tokenUsage?: { inputTokens: number; outputTokens: number };
  createdAt: Date;
}

const citationSchema = new Schema<MessageCitation>(
  {
    nodeKey: { type: String, required: true },
    path: { type: String, required: true },
    symbol: { type: String },
    startLine: { type: Number },
    endLine: { type: Number },
    why: { type: String, required: true },
    certainty: { type: String, enum: ['confirmed', 'inferred'], default: 'confirmed' },
  },
  { _id: false }
);

const flowStepSchema = new Schema<ExecutionFlowStep>(
  {
    step: { type: Number, required: true },
    path: { type: String, required: true },
    symbol: { type: String },
    layer: { type: String },
    edgeKind: { type: String },
    certainty: { type: String, enum: ['confirmed', 'inferred'], default: 'inferred' },
    description: { type: String, required: true },
  },
  { _id: false }
);

const conversationMessageSchema = new Schema<ConversationMessageDocument>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    repoId: { type: Schema.Types.ObjectId, ref: 'Repo', required: true, index: true },
    analysisId: { type: Schema.Types.ObjectId, ref: 'Analysis', required: true, index: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    citations: { type: [citationSchema], default: [] },
    executionFlow: { type: [flowStepSchema], default: [] },
    relatedDependencies: { type: [String], default: [] },
    evidenceLimitations: { type: [String], default: [] },
    insufficientEvidence: { type: Boolean, default: false },
    aiUsed: { type: Boolean, default: false },
    semanticUsed: { type: Boolean, default: false },
    modelVersion: { type: String },
    tokenUsage: {
      type: {
        inputTokens: { type: Number },
        outputTokens: { type: Number },
      },
      _id: false,
      default: undefined,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

conversationMessageSchema.index({ conversationId: 1, createdAt: 1 });

export const ConversationMessage = model<ConversationMessageDocument>(
  'ConversationMessage',
  conversationMessageSchema
);
