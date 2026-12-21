import type { PiCategoryNode, PiRelationType } from './product-intelligence.models';

export interface PiDiscoveredFamily {
  id?: string;
  familyKey?: string;
  familyName?: string;
  label?: string;
  productIdentity?: string;
  subtype?: string;
  memberIds?: string[];
  memberNames?: string[];
  memberCount?: number;
  sampleCodes?: string[];
  suggestedCategory?: string;
  coherenceScore?: number;
  necessityVerdict?: any;
  shouldCreateCategory?: boolean;
  isOutlier?: boolean;
  [key: string]: any;
}

export interface PiDuplicateCategoryAlert {
  id: string;
  categoryA?: string;
  categoryB?: string;
  categoryAId?: string;
  categoryAName?: string;
  categoryBId?: string;
  categoryBName?: string;
  similarity: number;
  recommendation?: string;
  [key: string]: any;
}

export interface PiCategoryChangePreview {
  id?: string;
  operation?: any;
  changeType?: string;
  sourceCategoryId?: string;
  targetCategoryId?: string;
  proposedName?: string;
  affectedProductIds?: string[];
  affectedCount?: number;
  conflicts?: string[];
  summary: string;
  items?: any[];
  [key: string]: any;
}

export interface PiCategoryVersionSnapshot {
  id?: string;
  version: number | string;
  timestamp?: string;
  createdAt?: string;
  reason?: string;
  actor?: string;
  createdBy?: string;
  note?: string;
  categories: PiCategoryNode[];
  [key: string]: any;
}

export interface PiKnowledgeEdge {
  id: string;
  source?: string;
  target?: string;
  sourceId?: string;
  sourceType?: string;
  targetId?: string;
  targetType?: string;
  relation: PiRelationType;
  confidence?: number;
  provenance?: string;
  validationStatus?: any;
  version?: number;
  weight?: number;
  [key: string]: any;
}

export interface PiPolicyConfig {
  autoApproveMin?: number;
  recommendMin?: number;
  reviewMin?: number;
  subtypeMinProducts?: number;
  newCategoryMinProducts?: number;
  blockAutoOnConflict?: boolean;
  ruleVersion?: string;
  autoAcceptThreshold?: number;
  reviewThreshold?: number;
  allowAutoCreateCategory?: boolean;
  [key: string]: any;
}

export interface PiFeedbackEvent {
  id: string;
  productId: string;
  productName?: string;
  originalCategory?: any;
  userDecision?: 'APPROVED' | 'REJECTED' | 'CORRECTED' | string;
  predictedCategoryId?: string;
  correctedCategoryId?: string;
  correctedCategory?: any;
  reason?: string;
  modelVersion?: any;
  ruleVersion?: any;
  actor?: string;
  timestamp: string;
  [key: string]: any;
}

export interface PiAuditEvent {
  id: string;
  type?: string;
  action?: string;
  actor?: string;
  actorRole?: any;
  targetId?: string;
  detail?: string;
  modelVersion?: string;
  ruleVersion?: string;
  timestamp: string;
  summary?: string;
  [key: string]: any;
}
