import type {
  AisrpInputChannel,
  BarcodeSymbology,
  Gs1ParsedData,
  ImageQualityReport,
  LabelUnderstandingResult,
  MatchRiskLevel,
  MatchStage,
  QrIntelligenceResult
} from './aisrp.models';
import type { CodeDiffSegment, TechnicalAttributeConflict } from './aisrp-catalog.models';
import type { StokKarti } from './inventory.models';

export type RecognitionDecisionCode = 'AUTO_MATCH' | 'CONFIRM_REQUIRED' | 'AMBIGUOUS' | 'UNMATCHED' | 'REJECTED' | string;
export type RecognitionLifecycleState = 'IDLE' | 'CAPTURING' | 'ANALYZING' | 'RESOLVED' | 'NEEDS_REVIEW' | 'ERROR' | string;

export interface RecognitionOperationContext {
  operationType?: string;
  allowedPartIds?: string[];
  hardScopeRestrict?: boolean;
  warehouseId?: string;
  [key: string]: any;
}

export interface RecognitionEvidenceItem {
  type?: string;
  group?: string;
  source?: string;
  channel?: AisrpInputChannel;
  label?: string;
  value?: string;
  rawValue?: string;
  normalizedValue?: string;
  score?: number;
  verified?: boolean;
  detail?: string;
  [key: string]: any;
}

export interface RecognitionCandidate {
  part?: StokKarti;
  partId?: string;
  productCode?: string;
  productName?: string;
  confidence: number;
  stage?: MatchStage;
  riskLevel?: MatchRiskLevel;
  evidence?: RecognitionEvidenceItem[];
  evidences?: RecognitionEvidenceItem[];
  codeDiff?: CodeDiffSegment[];
  conflicts?: TechnicalAttributeConflict[];
  [key: string]: any;
}

export interface RecognitionObservationInput {
  channel?: AisrpInputChannel;
  rawValue?: string;
  barcodeValue?: string;
  productCodeText?: string;
  symbology?: BarcodeSymbology;
  ocrText?: string;
  context?: RecognitionOperationContext;
  timestamp?: string | number;
  [key: string]: any;
}

export interface UnifiedRecognitionResult {
  id?: string;
  state?: RecognitionLifecycleState;
  channel?: AisrpInputChannel;
  decision: RecognitionDecisionCode;
  autoAccepted?: boolean;
  confidence: number;
  rawInput?: string;
  symbology?: BarcodeSymbology;
  gs1?: Gs1ParsedData;
  qr?: QrIntelligenceResult;
  label?: LabelUnderstandingResult;
  imageQuality?: ImageQualityReport;
  winner?: RecognitionCandidate | null;
  bestCandidate?: RecognitionCandidate | null;
  candidates: RecognitionCandidate[];
  evidence?: RecognitionEvidenceItem[];
  timestamp?: string | number;
  latencyMs?: number;
  [key: string]: any;
}

export interface RecognitionEvent {
  id?: string;
  eventId?: string;
  sessionId?: string;
  sequence?: number;
  source?: AisrpInputChannel;
  rawValue?: string;
  normalizedValue?: string;
  format?: BarcodeSymbology;
  type?: string;
  timestamp?: string | number;
  decodeDurationMs?: number;
  gs1?: Gs1ParsedData;
  qr?: QrIntelligenceResult;
  label?: LabelUnderstandingResult;
  result?: UnifiedRecognitionResult;
  detail?: string;
  [key: string]: any;
}

export interface RecognitionHistoryEntry {
  id: string;
  observationId?: any;
  timestamp?: string | number;
  timestampIso?: string;
  channel?: AisrpInputChannel;
  rawInput?: string;
  matchedCode?: string;
  matchedName?: string;
  selectedPartId?: string;
  selectedProductCode?: string;
  userCorrected?: boolean;
  explanation?: any;
  riskLevel?: any;
  confidence: number;
  decision: RecognitionDecisionCode;
  [key: string]: any;
}

export interface UnmatchedRecognitionEntry {
  id: string;
  timestamp?: string | number;
  timestampIso?: string;
  operationType?: any;
  channel?: AisrpInputChannel;
  rawInput?: string;
  detectedBarcode?: any;
  detectedProductCode?: any;
  detectedName?: any;
  ocrText?: string;
  failureReason?: any;
  riskLevel?: any;
  topCandidates?: RecognitionCandidate[];
  reason?: string;
  resolvedCode?: string;
  [key: string]: any;
}
