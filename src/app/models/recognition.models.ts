import type { StokKarti } from './inventory.models';

export type RecognitionLifecycleState =
  | 'INITIALIZING' | 'READY' | 'CAPTURING' | 'ANALYZING'
  | 'BARCODE_DETECTED' | 'TEXT_DETECTED' | 'MATCHING'
  | 'HIGH_CONFIDENCE' | 'NEEDS_CONFIRMATION' | 'UNMATCHED'
  | 'ARCHIVED_MATCH' | 'CONFLICT_DETECTED'
  | 'COMMIT_PENDING' | 'COMMITTED' | 'ERROR' | 'PAUSED';

export type MatchRiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type RecognitionDecisionCode =
  | 'AUTO_ACCEPT'
  | 'NEEDS_CONFIRMATION'
  | 'CONFIDENCE_HIGH_BUT_MATCH_NOT_SAFE'
  | 'ARCHIVED_MATCH'
  | 'CONFLICT_DETECTED'
  | 'LOW_CONFIDENCE_UNMATCHED'
  | 'INVALID_INPUT';

export type RecognitionEvidenceType =
  | 'exact_barcode' | 'normalized_gtin' | 'exact_product_code' | 'exact_sku_mpn'
  | 'confirmed_alias' | 'supplier_reference' | 'ocr_weighted_code'
  | 'product_name_tokens' | 'code_grammar' | 'operational_context' | 'historical_feedback';

export type EvidenceIndependentGroup =
  | 'barcode_decode' | 'ocr_code' | 'ocr_name' | 'catalog_alias' | 'supplier_ref' | 'context' | 'history';

export interface RecognitionEvidenceItem {
  type: RecognitionEvidenceType;
  group: EvidenceIndependentGroup;
  source: 'zxing' | 'native_detector' | 'tesseract' | 'manual' | 'catalog' | 'context' | 'learning';
  rawValue: string;
  normalizedValue: string;
  score: number; // 0..100
  verified: boolean;
  detail: string;
}

export interface CodeDiffSegment {
  text: string;
  different: boolean;
}

export interface TechnicalAttributeConflict {
  attribute: 'diameter' | 'length' | 'standard' | 'dimension' | 'material' | 'numeric_segment';
  leftValue: string;
  rightValue: string;
  severity: MatchRiskLevel;
  message: string;
}

export interface RecognitionCandidate {
  part: StokKarti;
  confidence: number; // 0..100
  barcodeScore: number;
  productCodeScore: number;
  productNameScore: number;
  supplierRefScore: number;
  contextScore: number;
  riskLevel: MatchRiskLevel;
  riskReasons: string[];
  evidences: RecognitionEvidenceItem[];
  explanation: string;
  diffAgainstPeer?: CodeDiffSegment[];
  outOfContextScope?: boolean;
}

export type RecognitionOperationType =
  | 'goods_receiving' | 'order_processing' | 'request_fulfillment'
  | 'subcontracting' | 'stock_counting' | 'stock_transfer' | 'general_search';

export interface RecognitionOperationContext {
  operationType: RecognitionOperationType;
  allowedPartIds?: readonly string[];
  preferredSupplierId?: string;
  warehouseId?: string;
  locationId?: string;
  hardScopeRestrict?: boolean;
  autoAcceptEnabled?: boolean;
  highConfidenceThreshold?: number; // default 95
  mediumConfidenceThreshold?: number; // default 75
  minCandidateMargin?: number; // default 8
}

export interface RecognitionObservationInput {
  observationId?: string;
  barcodeValue?: string;
  barcodeFormat?: string;
  barcodeSource?: 'zxing' | 'native_detector' | 'manual';
  productCodeText?: string;
  ocrText?: string;
  imageQualityScore?: number; // 0..1
  timestampIso?: string;
}

export interface UnifiedRecognitionResult {
  observationId: string;
  state: RecognitionLifecycleState;
  decision: RecognitionDecisionCode;
  autoAccepted: boolean;
  confidence: number;
  candidateMargin: number;
  riskLevel: MatchRiskLevel;
  riskReasons: string[];
  winner: RecognitionCandidate | null;
  candidates: RecognitionCandidate[];
  archivedMatch: StokKarti | null;
  contextConflictMessage: string | null;
  detectedBarcode: string;
  detectedProductCode: string;
  detectedName: string;
  barcodeInvalidReason: string | null;
  explanation: string;
  latencyMs: number;
}

export interface ConfirmedAliasEntry {
  id: string;
  rawValue: string;
  normalizedValue: string;
  partId: string;
  productCode: string;
  supplierId?: string;
  trustLevel: 'user_confirmed' | 'repeatedly_validated' | 'trusted_catalog';
  confirmCount: number;
  approvedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface UnmatchedRecognitionEntry {
  id: string;
  timestampIso: string;
  operationType: RecognitionOperationType;
  detectedBarcode: string;
  detectedProductCode: string;
  detectedName: string;
  ocrText: string;
  failureReason: string;
  riskLevel: MatchRiskLevel;
  topCandidates: RecognitionCandidate[];
}

export interface RecognitionHistoryEntry {
  id: string;
  observationId: string;
  timestampIso: string;
  decision: RecognitionDecisionCode;
  confidence: number;
  riskLevel: MatchRiskLevel;
  selectedPartId?: string;
  selectedProductCode?: string;
  userCorrected: boolean;
  explanation: string;
}
