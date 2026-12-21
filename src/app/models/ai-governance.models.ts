export type AiUserRole = 'admin' | 'purchasing_manager' | 'warehouse_operator' | 'finance_analyst' | 'viewer' | string;
export type GatewayDecisionStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXECUTED' | 'FAILED' | string;
export type ReportTemplateId = string;
export type LearnedRuleStatus = 'DRAFT' | 'ACTIVE' | 'REJECTED' | 'ARCHIVED' | string;

export interface AiRoleDefinition {
  id: AiUserRole;
  label: string;
  description?: string;
  canApproveActions?: boolean;
  allowedTools?: string[];
  [key: string]: any;
}

export interface AiToolPolicyEntry {
  name?: string;
  toolName?: string;
  tier?: string;
  module?: string;
  category?: string;
  description?: string;
  requiresApproval?: boolean;
  allowedRoles?: AiUserRole[];
  [key: string]: any;
}

export interface GatewayApprovalRecord {
  id: string;
  actionType?: string;
  toolName?: string;
  title?: string;
  summary?: string;
  requestedBy?: string;
  requestedAt?: string;
  status?: GatewayDecisionStatus;
  payload?: Record<string, any>;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  [key: string]: any;
}

export interface GatewayAuditEntry {
  id: string;
  timestamp?: string;
  occurredAt?: string;
  actor?: string;
  userId?: string;
  role: AiUserRole;
  toolName?: string;
  action: string;
  outcome?: string;
  approvalStatus?: GatewayDecisionStatus;
  summary?: string;
  parametersPreview?: string;
  correlationId?: string;
  immutable?: boolean;
  detail?: string;
  [key: string]: any;
}

export interface RagDocumentChunk {
  id: string;
  documentId: string;
  index?: number;
  text?: string;
  content?: string;
  tokens?: string[];
  [key: string]: any;
}

export interface RagExtractedQuoteRow {
  supplier?: string;
  productCode?: string;
  productName?: string;
  quantity?: number;
  unitPrice?: number;
  currency?: string;
  [key: string]: any;
}

export interface RagDocumentRecord {
  id: string;
  title?: string;
  fileName: string;
  mimeType?: string;
  uploadedAt?: string;
  chunkCount?: number;
  chunks?: RagDocumentChunk[];
  extractedQuotes?: RagExtractedQuoteRow[];
  [key: string]: any;
}

export interface RagSearchHit {
  documentId: string;
  documentTitle?: string;
  chunkId?: string;
  excerpt: string;
  score: number;
  [key: string]: any;
}
