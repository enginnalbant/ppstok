export type AiUserRole =
  | 'viewer'
  | 'operator'
  | 'procurement_manager'
  | 'finance_manager'
  | 'admin';

export type AiToolPermissionTier = 'READ' | 'DRAFT' | 'APPROVAL_REQUIRED';

export interface AiRoleDefinition {
  readonly id: AiUserRole;
  readonly label: string;
  readonly allowedTiers: readonly AiToolPermissionTier[];
  readonly summary: string;
}

export interface AiToolPolicyEntry {
  readonly name: string;
  readonly tier: AiToolPermissionTier;
  readonly module: 'Stok' | 'Satınalma' | 'Fason' | 'Cari' | 'Graf & RAG' | 'Rapor';
  readonly description: string;
}

export type GatewayDecisionStatus = 'EXECUTED' | 'PENDING_APPROVAL' | 'DENIED';
export type GatewayApprovalStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

export interface GatewayApprovalRecord {
  id: string;
  toolName: string;
  requestedBy: string;
  requestedRole: AiUserRole;
  title: string;
  description: string;
  parameters: Record<string, unknown>;
  status: GatewayApprovalStatus;
  correlationId: string;
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
}

export interface GatewayAuditEntry {
  id: string;
  userId: string;
  role: AiUserRole;
  toolName: string;
  action: string;
  approvalStatus: 'NOT_REQUIRED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'DENIED';
  summary: string;
  parametersPreview: string;
  correlationId: string;
  occurredAt: string;
  immutable: true;
}

export type RagDocumentVerificationStatus = 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';

export interface RagExtractedQuoteRow {
  productCode: string;
  productName: string;
  unitPrice: number;
  currency: string;
  pageNumber: number;
}

export interface RagDocumentChunk {
  id: string;
  documentId: string;
  fileName: string;
  chunkIndex: number;
  pageNumber: number;
  sectionHeading: string;
  text: string;
  vector: number[];
}

export interface RagDocumentRecord {
  id: string;
  fileName: string;
  mimeType: string;
  fileSha256: string;
  pageCount: number;
  chunkCount: number;
  extractedRows: RagExtractedQuoteRow[];
  verificationStatus: RagDocumentVerificationStatus;
  embeddingModel: string;
  embeddingDimension: number;
  uploadedBy: string;
  createdAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface RagSearchHit {
  chunkId: string;
  documentId: string;
  fileName: string;
  pageNumber: number;
  sectionHeading: string;
  score: number;
  excerpt: string;
  verificationStatus: RagDocumentVerificationStatus;
}
