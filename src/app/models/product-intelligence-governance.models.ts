import type { PiCategoryNode, PiKnowledgeStatus } from './product-intelligence.models';

export interface PiPolicyConfig {
  autoApproveMin: number;
  recommendMin: number;
  reviewMin: number;
  subtypeMinProducts: number;
  newCategoryMinProducts: number;
  blockAutoOnConflict: boolean;
  ruleVersion: string;
}

export interface PiTerminologyRule {
  id: string;
  alias: string;
  canonical: string;
  semanticType: 'IDENTITY' | 'SUBTYPE' | 'MATERIAL' | 'SURFACE' | 'STANDARD';
  family: string;
  language: 'tr' | 'en' | 'mixed';
  status: PiKnowledgeStatus;
}

export interface PiDiscoveredFamily {
  familyKey: string;
  familyName: string;
  productIdentity: string;
  subtype: string | null;
  memberIds: string[];
  memberNames: string[];
  coherenceScore: number;
  necessityVerdict:
    | 'EXISTING_CATEGORY_SUFFICIENT'
    | 'SINGLE_PRODUCT_NO_AUTO_CATEGORY'
    | 'PREFER_EXISTING_CATEGORY'
    | 'EVALUATE_SUBTYPE_PROPOSAL'
    | 'CONSIDER_NEW_CATEGORY_PROPOSAL';
  shouldCreateCategory: boolean;
  isOutlier: boolean;
}

export interface PiDuplicateCategoryAlert {
  id: string;
  categoryAId: string;
  categoryAName: string;
  categoryBId: string;
  categoryBName: string;
  similarity: number;
  recommendation: string;
}

export interface PiCategoryVersionSnapshot {
  version: number;
  timestamp: string;
  reason: string;
  actor: string;
  categories: PiCategoryNode[];
}

export interface PiCategoryChangePreview {
  operation: 'CREATE' | 'MERGE' | 'SPLIT' | 'RENAME' | 'REPARENT' | 'ARCHIVE' | 'RESTORE';
  sourceCategoryId?: string;
  targetCategoryId?: string;
  proposedName?: string;
  affectedProductIds: string[];
  conflicts: string[];
  summary: string;
}

export interface PiFeedbackEvent {
  id: string;
  productId: string;
  productName: string;
  originalCategory: string | null;
  userDecision: 'APPROVED' | 'CORRECTED' | 'REJECTED';
  correctedCategory: string | null;
  reason: string;
  modelVersion: string;
  ruleVersion: string;
  timestamp: string;
}

export interface PiVerifiedExample {
  id: string;
  productId: string;
  productName: string;
  productIdentity: string;
  categoryName: string;
  status: PiKnowledgeStatus;
  sourceFeedbackId: string;
  timestamp: string;
}

export interface PiScenarioCheck {
  scenarioCode: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
  title: string;
  passed: boolean;
  summary: string;
  details: string;
}

export interface PiEvaluationReport {
  runId: string;
  timestamp: string;
  modelVersion: string;
  ruleVersion: string;
  totalCases: number;
  identityAccuracy: number;
  attributePrecision: number;
  attributeRecall: number;
  categoryPrecision: number;
  categoryRecall: number;
  topKAccuracy: number;
  hierarchicalAccuracy: number;
  duplicateDetectionPrecision: number;
  falseCategoryCreationRate: number;
  unclassifiedRate: number;
  calibrationError: number;
  humanCorrectionRate: number;
  scenarios: PiScenarioCheck[];
}

export interface PiAuditEvent {
  id: string;
  action: string;
  actor: string;
  actorRole: 'ADMIN' | 'TAXONOMY_GOVERNOR' | 'CATALOG_REVIEWER' | 'SYSTEM';
  targetId: string;
  detail: string;
  modelVersion: string;
  ruleVersion: string;
  timestamp: string;
}

export interface PiModelEntry {
  id: string;
  name: string;
  version: string;
  tier: string;
  provider: string;
  status: 'ACTIVE' | 'STANDBY' | 'OFFLINE_FALLBACK';
  latencyMs: number;
  handledSharePct: number;
}
