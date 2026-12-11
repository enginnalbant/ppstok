import type { PiPortClassification } from './product-intelligence-taxonomy.models';

export type PiDecisionAction =
  | 'AUTO_APPROVAL_ELIGIBLE'
  | 'RECOMMENDATION'
  | 'HUMAN_REVIEW_REQUIRED'
  | 'UNCLASSIFIED';

export type PiCategoryLifecycleState =
  | 'DISCOVERED'
  | 'PROPOSED'
  | 'VALIDATING'
  | 'APPROVED'
  | 'ACTIVE'
  | 'MONITORED'
  | 'REJECTED'
  | 'MERGE_PENDING'
  | 'SPLIT_PENDING'
  | 'ARCHIVED'
  | 'RESTORED';

export type PiKnowledgeStatus = 'VERIFIED' | 'UNVERIFIED_AI' | 'REJECTED' | 'EXPERIMENTAL';

export type PiRelationType =
  | 'IS_A'
  | 'BELONGS_TO'
  | 'HAS_ATTRIBUTE'
  | 'HAS_STANDARD'
  | 'MADE_OF'
  | 'HAS_VARIANT'
  | 'RELATED_TO'
  | 'SYNONYM_OF'
  | 'PARENT_OF'
  | 'COMPATIBLE_WITH'
  | 'REPLACES'
  | 'DERIVED_FROM';

export interface PiProductInput {
  productId: string;
  productName: string;
  description?: string;
  sku?: string;
  barcode?: string;
  brand?: string;
  manufacturer?: string;
  existingCategory?: string;
  stockQty?: number;
}

export interface PiExtractedExpression {
  text: string;
  semanticType: string;
  canonical: string;
  confidence: number;
}

export interface PiExtractedAttribute {
  key: string;
  value: string;
  unit?: string;
  confidence: number;
  provenance: string;
}

export interface PiProductAnalysis {
  productId: string;
  originalName: string;
  normalizedName: string;
  detectedLanguage: 'tr' | 'en' | 'mixed-tr-en' | 'unknown';
  productIdentity: string;
  productFamily: string;
  productSubtype: string | null;
  expressions: PiExtractedExpression[];
  attributes: PiExtractedAttribute[];
  unknownTerms: string[];
  hasContextConflict: boolean;
  conflictReason: string | null;
}

export interface PiConfidenceBreakdown {
  overall: number;
  identity: number;
  categoryMatch: number;
  attributeExtraction: number;
}

export interface PiCategoryCandidateScore {
  categoryId: string;
  categoryName: string;
  categoryPath: string[];
  score: number;
  matchedSignals: string[];
  rejectionReason: string | null;
}

export interface PiClassificationResult {
  productId: string;
  productName: string;
  sku?: string;
  productIdentity: string;
  productFamily: string;
  productSubtype: string | null;
  proposedCategoryId: string | null;
  proposedCategory: string | null;
  categoryPath: string[];
  attributes: PiExtractedAttribute[];
  confidence: PiConfidenceBreakdown;
  decision: PiDecisionAction;
  requiresReview: boolean;
  conflictDetected: boolean;
  conflictReason: string | null;
  evidence: string[];
  alternatives: PiCategoryCandidateScore[];
  modelVersion: string;
  ruleVersion: string;
  inferenceTier: string;
  approvalState: 'PENDING' | 'APPROVED' | 'CORRECTED' | 'REJECTED';
  approvedCategory?: string;
  analyzedAt: string;
  portTaxonomy?: PiPortClassification;
}

export interface PiCategoryNode {
  id: string;
  name: string;
  parentId: string | null;
  path: string[];
  description: string;
  lifecycleState: PiCategoryLifecycleState;
  expectedIdentities: string[];
  expectedFamily: string;
  version: number;
  productCount?: number;
}

export interface PiKnowledgeEdge {
  id: string;
  sourceId: string;
  sourceType: string;
  targetId: string;
  targetType: string;
  relation: PiRelationType;
  confidence: number;
  provenance: string;
  validationStatus: PiKnowledgeStatus;
  version: number;
}
