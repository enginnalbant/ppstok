import type {
  AisrpGraphNodeType,
  AisrpGraphRelationType,
  IdentifierScheme,
  MatchRiskLevel,
  MatchStage,
  ResolutionStatus,
  VerificationStatus
} from './aisrp.models';

export interface ProductIdentifierRecord {
  id: string;
  tenantId?: string;
  partId?: string;
  productId?: string;
  productCode?: string;
  scheme: IdentifierScheme;
  value?: string;
  rawValue?: string;
  canonicalValue?: string;
  source?: any;
  verified?: boolean;
  verificationStatus?: VerificationStatus;
  isPrimary?: boolean;
  isActive?: boolean;
  createdAt?: string;
  [key: string]: any;
}

export interface ResolutionEvidence {
  source?: string;
  stage?: string;
  label?: string;
  matchedValue?: string;
  weight?: number;
  score?: number;
  verified?: boolean;
  detail?: any;
  [key: string]: any;
}

export interface ResolutionCandidate {
  partId?: string;
  productId?: string;
  productCode: string;
  productName: string;
  category?: string;
  unit?: string;
  score: number;
  stage?: MatchStage;
  matchStage?: MatchStage;
  riskLevel?: MatchRiskLevel;
  evidence?: ResolutionEvidence[];
  evidences?: ResolutionEvidence[];
  [key: string]: any;
}

export interface ProductResolutionResult {
  eventId?: string;
  status: ResolutionStatus;
  confidence?: number;
  matchedProductId?: any;
  matchedProductCode?: string;
  matchedProductName?: string;
  matchStage?: MatchStage;
  candidate?: ResolutionCandidate | null;
  bestMatch?: ResolutionCandidate | null;
  candidates?: ResolutionCandidate[];
  explanation?: string;
  query?: string;
  [key: string]: any;
}

export interface CodeDiffSegment {
  text: string;
  kind?: 'same' | 'added' | 'removed' | 'changed' | string;
  different?: boolean;
  [key: string]: any;
}

export interface TechnicalAttributeConflict {
  attribute?: string;
  leftValue?: string;
  rightValue?: string;
  observed?: string;
  expected?: string;
  message?: string;
  severity?: MatchRiskLevel;
  [key: string]: any;
}

export interface ConfirmedAliasEntry {
  id: string;
  alias?: string;
  canonicalCode?: string;
  rawValue?: string;
  normalizedValue?: string;
  partId?: string;
  productCode?: string;
  supplierId?: string;
  trustLevel?: string;
  confirmCount?: number;
  approvedBy?: string;
  confirmedBy?: string;
  confirmedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface AisrpLocalCatalogEntry {
  productId?: string;
  productCode?: string;
  productName?: string;
  code?: string;
  name?: string;
  barcode?: string;
  sku?: any;
  category?: string;
  unit?: string;
  safetyStock?: number;
  initialQty?: number;
  family?: string;
  aliases?: string[];
  updatedAt?: string;
  [key: string]: any;
}

export interface AisrpGraphNode {
  id: string;
  type?: AisrpGraphNodeType;
  nodeType?: AisrpGraphNodeType;
  label: string;
  data?: Record<string, any>;
  [key: string]: any;
}

export interface AisrpGraphEdge {
  id: string;
  from?: string;
  to?: string;
  fromNodeId?: string;
  toNodeId?: string;
  relation?: AisrpGraphRelationType;
  relationType?: AisrpGraphRelationType;
  verificationStatus?: VerificationStatus;
  weight?: number;
  [key: string]: any;
}
