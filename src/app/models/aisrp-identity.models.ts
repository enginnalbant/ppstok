import type { AisrpInputChannel } from './aisrp-recognition.models';

export type IdentifierScheme =
  | 'EAN'
  | 'UPC'
  | 'GTIN'
  | 'SKU'
  | 'MPN'
  | 'QR'
  | 'INTERNAL'
  | 'ALIAS'
  | 'HISTORICAL'
  | 'PACKAGING';

export type VerificationStatus = 'pending' | 'verified' | 'rejected';

export interface ProductIdentifierRecord {
  id: string;
  tenantId: string;
  productId: string;
  scheme: IdentifierScheme;
  rawValue: string;
  canonicalValue: string;
  source: AisrpInputChannel | 'import';
  verificationStatus: VerificationStatus;
  isPrimary: boolean;
  isActive: boolean;
  createdAt: string;
}

export type ResolutionStatus =
  | 'exact_match'
  | 'probable_match'
  | 'ambiguous_match'
  | 'unmatched'
  | 'invalid_input';

export type MatchStage =
  | 'exact_identifier'
  | 'exact_sku_mpn'
  | 'alias_historical'
  | 'prefix_token'
  | 'trigram_fuzzy'
  | 'semantic_vector'
  | 'graph_context'
  | 'ai_rerank';

export interface ResolutionEvidence {
  stage: MatchStage;
  label: string;
  detail: string;
  score: number;
  verified: boolean;
}

export interface ResolutionCandidate {
  productId: string;
  productCode: string;
  productName: string;
  category?: string;
  unit?: string;
  score: number;
  matchStage: MatchStage;
  evidences: ResolutionEvidence[];
  matchedAttributes?: Record<string, string>;
  graphRelations?: string[];
}

export interface ProductResolutionResult {
  eventId: string;
  status: ResolutionStatus;
  confidence: number;
  matchedProductId?: string;
  matchedProductCode?: string;
  matchedProductName?: string;
  matchStage?: MatchStage;
  candidate?: ResolutionCandidate;
  competingCandidates: ResolutionCandidate[];
  evidences: ResolutionEvidence[];
  aiUsed: boolean;
  indexPath: 'exact' | 'lexical' | 'hybrid_ai' | 'none';
  latencyMs: number;
  explanation: string;
}

export type AisrpGraphNodeType =
  | 'Product'
  | 'Identifier'
  | 'Brand'
  | 'Category'
  | 'Attribute'
  | 'Label'
  | 'Warehouse'
  | 'Location'
  | 'Batch'
  | 'Serial';

export type AisrpGraphRelationType =
  | 'HAS_IDENTIFIER'
  | 'HAS_ATTRIBUTE'
  | 'BELONGS_TO_CATEGORY'
  | 'HAS_BRAND'
  | 'SAME_PRODUCT_FAMILY_AS'
  | 'SIMILAR_TO'
  | 'SUBSTITUTE_FOR'
  | 'PACKAGED_AS'
  | 'STORED_AT'
  | 'ASSOCIATED_WITH_BATCH'
  | 'OBSERVED_ON_LABEL';

export interface AisrpGraphNode {
  id: string;
  tenantId: string;
  nodeType: AisrpGraphNodeType;
  entityId: string;
  label: string;
  properties: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface AisrpGraphEdge {
  id: string;
  tenantId: string;
  fromNodeId: string;
  relationType: AisrpGraphRelationType;
  toNodeId: string;
  source: string;
  confidence: number;
  verificationStatus: VerificationStatus;
  createdAt: string;
}

export interface AisrpFeedbackRecord {
  id: string;
  tenantId: string;
  eventId?: string;
  originalInput: string;
  recognitionOutput: string;
  candidateProductIds: string[];
  selectedProductId?: string;
  correctedAttributes?: Record<string, string>;
  addedAlias?: string;
  verificationStatus: VerificationStatus;
  modelVersion: string;
  timestamp: string;
  reason: string;
}
