import { api } from './client';
import type { ApiSuccess, Pagination } from './types';

function unwrap<T>(res: { data: ApiSuccess<T> }): T {
  return res.data.data;
}

/* ── Cancel Analysis (Phase 1) ─────────────────────────────────────────── */

export async function cancelAnalysis(analysisId: string): Promise<void> {
  await api.post(`/analyses/${analysisId}/cancel`);
}

/* ── Architectural X-Ray (Phase 2) ─────────────────────────────────────── */

export interface ArchitectureLayerSummary {
  layer: string;
  moduleCount: number;
  fileCount: number;
  symbolCount: number;
  loc: number;
  incomingDependencies: number;
  outgoingDependencies: number;
  modules: string[];
}

export interface ArchitectureModule {
  id: string;
  name: string;
  path: string;
  primaryLayer: string;
  secondaryLayers: string[];
  confidence: number;
  role: string;
  fileCount: number;
  symbolCount: number;
  loc: number;
  fanIn: number;
  fanOut: number;
  instability: number;
  files: string[];
  entryPoints: string[];
  evidence: string[];
}

export interface ArchitectureEntryPoint {
  path: string;
  symbol?: string;
  kind: string;
  layer: string;
  confidence: number;
  evidence: string[];
}

export interface ArchitectureFinding {
  code: string;
  severity: 'low' | 'medium' | 'high';
  title: string;
  message: string;
  evidence: string[];
  references: { modules: string[]; files: string[]; symbols: string[] };
}

export interface ArchitectureOverview {
  analysisId: string;
  commitSha: string | null;
  cached: boolean;
  primaryPattern: string;
  patternConfidence: number;
  patterns: Array<{ pattern: string; confidence: number; evidence: string[] }>;
  layers: ArchitectureLayerSummary[];
  entryPoints: ArchitectureEntryPoint[];
  metrics: {
    layerCount: number;
    moduleCount: number;
    fileCount: number;
    symbolCount: number;
    entryPointCount: number;
    crossLayerRatio: number;
    circularRelationshipCount: number;
    unexpectedDependencyCount: number;
    isolatedModuleCount: number;
    bottleneckCount: number;
    modularityScore: number;
  };
  findings: ArchitectureFinding[];
}

export async function getArchitectureOverview(analysisId: string): Promise<ArchitectureOverview> {
  return unwrap(await api.get<ApiSuccess<ArchitectureOverview>>(`/insights/${analysisId}/architecture`));
}

export async function getArchitectureModules(
  analysisId: string,
  params?: { layer?: string; role?: string }
): Promise<{ modules: ArchitectureModule[]; count: number }> {
  return unwrap(
    await api.get<ApiSuccess<{ modules: ArchitectureModule[]; count: number }>>(
      `/insights/${analysisId}/architecture/modules`,
      { params }
    )
  );
}

export async function getArchitectureRelationships(analysisId: string): Promise<{
  modules: Array<{ from: string; to: string; fromLayer: string; toLayer: string; weight: number; crossLayer: boolean; unexpected: boolean; isCircular: boolean }>;
  layers: Array<{ from: string; to: string; weight: number; unexpected: boolean; reason?: string }>;
}> {
  return unwrap(await api.get(`/insights/${analysisId}/architecture/relationships`));
}

/* ── Change Impact Simulator (Phase 3) ─────────────────────────────────── */

export type ChangeType =
  | 'modify_signature'
  | 'remove_method'
  | 'rename_symbol'
  | 'change_module_interface'
  | 'remove_import'
  | 'change_class_implementation';

export interface ImpactSimulationResponse {
  reportId: string;
  disclaimer: string;
  target: {
    input: string;
    resolvedKeys: string[];
    scope: string;
    primaryPath: string | null;
    layer: string;
    module: string | null;
    fanIn: number;
    fanOut: number;
    inCycle: boolean;
  };
  changeType: ChangeType;
  risk: {
    score: number;
    category: 'low' | 'medium' | 'high' | 'critical';
    parsingConfidence: number;
    reasons: string[];
  };
  summary: {
    directDependents: number;
    transitiveDependents: number;
    directDependencies: number;
    transitiveDependencies: number;
    affectedFileCount: number;
    affectedSymbolCount: number;
    affectedLayerCount: number;
    confirmedCount: number;
    inferredCount: number;
    maxDepth: number;
  };
  relationships: {
    callers: string[];
    callees: string[];
    subclasses: string[];
    superclasses: string[];
    importedBy: string[];
    imports: string[];
  };
  affectedFiles: string[];
  affectedLayers: string[];
  uncertainRelationships: Array<{ from: string; to: string; kind: string; reason: string }>;
  suggestedVerificationSteps: string[];
  recommendedTests: string[];
}

export async function simulateImpact(
  analysisId: string,
  body: { target: string; changeType: ChangeType; maxDepth?: number }
): Promise<ImpactSimulationResponse> {
  return unwrap(await api.post<ApiSuccess<ImpactSimulationResponse>>(`/insights/${analysisId}/impact/simulate`, body));
}

export async function listImpactReports(analysisId: string): Promise<{
  reports: Array<{ id: string; target: string; changeType: string; riskScore: number; riskCategory: string; affectedFileCount: number; createdAt: string }>;
}> {
  return unwrap(await api.get(`/insights/${analysisId}/impact/reports`));
}

export async function exportImpactReport(analysisId: string, reportId: string): Promise<Blob> {
  const res = await api.get(`/insights/${analysisId}/impact/reports/${reportId}/export`, {
    params: { format: 'markdown' },
    responseType: 'blob',
  });
  return res.data as Blob;
}

/* ── Ask Your Codebase (Phase 4) ───────────────────────────────────────── */

export interface ConversationDto {
  id: string;
  repoId: string;
  analysisId: string;
  commitSha: string | null;
  title: string;
  messageCount: number;
  lastMessageAt: string;
}

export interface ChatCitation {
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
  certainty: 'confirmed' | 'inferred';
  description: string;
}

export interface ConversationMessageDto {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: ChatCitation[];
  executionFlow: ExecutionFlowStep[];
  relatedDependencies: string[];
  evidenceLimitations: string[];
  insufficientEvidence: boolean;
  aiUsed: boolean;
  semanticUsed: boolean;
  modelVersion?: string | null;
  createdAt: string;
}

export async function createConversation(analysisId: string, title?: string): Promise<ConversationDto> {
  const data = unwrap(await api.post<ApiSuccess<{ conversation: ConversationDto }>>(`/ai/analyses/${analysisId}/conversations`, { title }));
  return data.conversation;
}

export async function listConversations(analysisId: string): Promise<ConversationDto[]> {
  const data = unwrap(await api.get<ApiSuccess<{ conversations: ConversationDto[] }>>(`/ai/analyses/${analysisId}/conversations`));
  return data.conversations;
}

export async function getConversation(conversationId: string): Promise<{
  conversation: ConversationDto;
  messages: ConversationMessageDto[];
}> {
  return unwrap(await api.get(`/ai/conversations/${conversationId}`));
}

export async function sendConversationMessage(
  conversationId: string,
  question: string
): Promise<{ userMessage: ConversationMessageDto; assistantMessage: ConversationMessageDto }> {
  return unwrap(await api.post(`/ai/conversations/${conversationId}/messages`, { question }));
}

export async function deleteConversation(conversationId: string): Promise<void> {
  await api.delete(`/ai/conversations/${conversationId}`);
}

/* ── Technical Debt Radar (Phase 5) ────────────────────────────────────── */

export interface DebtFindingDto {
  id: string;
  category: string;
  code: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  priority: number;
  priorityBreakdown: {
    severityBase: number;
    complexityFactor: number;
    architecturalFactor: number;
    dependentFactor: number;
    confidenceFactor: number;
  };
  title: string;
  description: string;
  path: string;
  symbol?: string;
  line?: number;
  evidence: string[];
  confidence: number;
  heuristic: boolean;
  estimatedMaintenanceImpact: string;
  suggestedRemediation: string;
}

export interface DebtOverviewDto {
  analysisId: string;
  disclaimer: string;
  repoHealthScore: number;
  totalDebtScore: number;
  findingCount: number;
  severityDistribution: Record<'low' | 'medium' | 'high' | 'critical', number>;
  categoryDistribution: Record<string, number>;
  topHotspots: Array<{
    path: string;
    layer: string;
    debtScore: number;
    findingCount: number;
    criticalCount: number;
    highCount: number;
    healthScore: number;
    loc: number;
  }>;
}

export async function getDebtOverview(analysisId: string): Promise<DebtOverviewDto> {
  return unwrap(await api.get(`/insights/${analysisId}/debt`));
}

export async function listDebtFindings(
  analysisId: string,
  params?: { category?: string; severity?: string; sort?: string; page?: number; limit?: number }
): Promise<{ findings: DebtFindingDto[]; pagination: Pagination }> {
  const res = await api.get<ApiSuccess<DebtFindingDto[]>>(`/insights/${analysisId}/debt/findings`, { params });
  return {
    findings: res.data.data,
    pagination: res.data.pagination ?? { total: res.data.data.length, page: 1, limit: 20, totalPages: 1 },
  };
}

export async function remediateDebtFinding(
  analysisId: string,
  findingId: string
): Promise<{
  applied: boolean;
  remediation: { explanation: string; suggestedSteps: string[]; tradeOffs: string[]; disclaimer: string };
}> {
  return unwrap(await api.post(`/insights/${analysisId}/debt/findings/${findingId}/remediate`));
}

export async function exportDebtReport(analysisId: string): Promise<Blob> {
  const res = await api.get(`/insights/${analysisId}/debt/report`, {
    params: { format: 'markdown' },
    responseType: 'blob',
  });
  return res.data as Blob;
}

/* ── Repository Evolution (Phase 6) ────────────────────────────────────── */

export interface CommitSummaryDto {
  sha: string;
  message: string;
  authorName: string;
  authoredAt: string;
  htmlUrl: string;
}

export interface HistoryPointDto {
  analysisId: string;
  commitSha: string | null;
  finishedAt: string;
  fileCount: number;
  symbolCount: number;
  cycleCount: number;
  healthScore: number | null;
  debtScore: number | null;
  moduleCount: number | null;
  modularityScore: number | null;
  primaryPattern: string | null;
}

export interface VersionComparisonDto {
  base: { analysisId: string; commitSha: string | null; healthScore: number; debtScore: number; fileCount: number; symbolCount: number; edgeCount: number; cycleCount: number };
  head: { analysisId: string; commitSha: string | null; healthScore: number; debtScore: number; fileCount: number; symbolCount: number; edgeCount: number; cycleCount: number };
  files: { added: string[]; removed: string[]; modified: Array<{ path: string; locDelta: number; fanInDelta: number; fanOutDelta: number }> };
  symbols: { added: Array<{ key: string; name: string | null; kind: string }>; removed: Array<{ key: string; name: string | null; kind: string }>; modified: Array<{ key: string; name: string | null; complexityDelta?: number }> };
  dependencies: { growthDelta: number; addedEdges: Array<{ from: string; to: string; kind: string }>; removedEdges: Array<{ from: string; to: string; kind: string }> };
  cycles: { newCycles: unknown[]; resolvedCycles: unknown[]; persistentCount: number };
  architecture: { basePattern: string; headPattern: string; patternChanged: boolean; newModules: string[]; removedModules: string[]; modularityDelta: number; couplingDelta: number };
  health: { scoreDelta: number; debtScoreDelta: number };
}

export async function getEvolutionHistory(repoId: string): Promise<{
  points: HistoryPointDto[];
  count: number;
  completeness: 'none' | 'single_snapshot' | 'multi_snapshot';
  note: string;
}> {
  return unwrap(await api.get(`/evolution/repos/${repoId}/history`));
}

export async function getCommitHistory(repoId: string): Promise<{ commits: CommitSummaryDto[] }> {
  return unwrap(await api.get(`/evolution/repos/${repoId}/commits`, { params: { limit: 20 } }));
}

export async function compareVersions(baseId: string, headId: string): Promise<VersionComparisonDto> {
  return unwrap(await api.get(`/evolution/compare/${baseId}/${headId}`));
}

export async function exportEvolutionReport(baseId: string, headId: string): Promise<Blob> {
  const res = await api.get(`/evolution/compare/${baseId}/${headId}/export`, {
    params: { format: 'markdown' },
    responseType: 'blob',
  });
  return res.data as Blob;
}
