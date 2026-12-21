export type PiConfidenceBand = 'HIGH' | 'MEDIUM' | 'LOW' | 'VERY_LOW' | string;
export type PiDecisionAction = 'AUTO_ACCEPT' | 'REVIEW' | 'SUGGEST_NEW_CATEGORY' | 'REJECT' | string;
export type PiRelationType = string;
export type PiAuditFlagType = string;

export interface PiConfidenceBreakdown {
  overall: number;
  identity: number;
  categoryMatch: number;
  attributeExtraction: number;
  [key: string]: any;
}

export interface PiProductInput {
  id?: string;
  productId?: string;
  productCode?: string;
  sku?: string;
  productName: string;
  description?: string;
  barcode?: string;
  manufacturer?: string;
  unit?: string;
  currentCategory?: string;
  existingCategory?: string;
  category?: string;
  stockQty?: number;
  notes?: string;
  [key: string]: any;
}

export interface PiExtractedExpression {
  raw?: string;
  text?: string;
  normalized?: string;
  canonical?: string;
  kind?: string;
  semanticType?: string;
  confidence?: number;
  [key: string]: any;
}

export interface PiExtractedAttribute {
  key: string;
  value: string;
  unit?: string;
  confidence?: number;
  [key: string]: any;
}

export interface PiCategoryNode {
  id: string;
  name: string;
  code?: string;
  parentId?: string | null;
  path?: string[];
  level?: number;
  keywords?: string[];
  description?: string;
  lifecycleState?: string;
  expectedIdentities?: string[];
  expectedFamily?: string;
  version?: number;
  active?: boolean;
  [key: string]: any;
}

export interface PiCategoryCandidateScore {
  categoryId: string;
  categoryName: string;
  score: number;
  reasons?: string[];
  [key: string]: any;
}

export interface PiClassificationResult {
  productId: string;
  productCode?: string;
  productName?: string;
  predictedCategoryId?: string;
  predictedCategoryName?: string;
  confidence: PiConfidenceBreakdown;
  confidenceBand?: PiConfidenceBand;
  action?: PiDecisionAction;
  decision?: PiDecisionAction;
  candidates?: PiCategoryCandidateScore[];
  explanation?: string;
  [key: string]: any;
}

export interface PiProductAnalysis {
  input?: PiProductInput;
  productId?: string;
  originalName?: string;
  normalizedName?: string;
  detectedLanguage?: 'unknown' | 'tr' | 'en' | 'mixed-tr-en' | string;
  productIdentity?: string;
  productFamily?: string;
  productSubtype?: string;
  tokens?: string[];
  expressions?: PiExtractedExpression[];
  attributes?: PiExtractedAttribute[];
  classification?: PiClassificationResult;
  conflictReason?: string;
  [key: string]: any;
}

export interface PiTerminologyRule {
  id: string;
  sourceTerm?: string;
  canonicalTerm?: string;
  alias?: string;
  canonical?: string;
  semanticType?: string;
  family?: string;
  language?: string;
  kind?: string;
  status?: string;
  active?: boolean;
  [key: string]: any;
}

export interface PiVerifiedExample {
  id: string;
  productId?: string;
  productCode?: string;
  productName: string;
  productIdentity?: string;
  categoryId?: string;
  categoryName?: string;
  status?: string;
  sourceFeedbackId?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  timestamp?: string;
  [key: string]: any;
}
