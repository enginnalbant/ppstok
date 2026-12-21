export type AisrpInputChannel = 'barcode' | 'qr' | 'ocr' | 'hid' | 'manual' | 'camera' | 'image' | 'label' | string;
export type BarcodeSymbology = 'EAN_13' | 'EAN_8' | 'CODE_128' | 'CODE_39' | 'QR_CODE' | 'DATA_MATRIX' | 'GS1_128' | 'UPC_A' | 'UNKNOWN' | string;
export type IdentifierScheme = 'INTERNAL_CODE' | 'EAN' | 'GTIN' | 'GS1' | 'SUPPLIER_SKU' | 'ALIAS' | 'QR' | string;
export type VerificationStatus = 'VERIFIED' | 'UNVERIFIED' | 'PENDING' | 'CONFLICT' | 'REJECTED' | string;
export type MatchStage = 'EXACT_CODE' | 'BARCODE' | 'ALIAS' | 'PREFIX' | 'FUZZY' | 'SEMANTIC' | 'GRAPH' | 'UNMATCHED' | string;
export type MatchRiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | string;
export type ResolutionStatus = 'RESOLVED' | 'AMBIGUOUS' | 'UNRESOLVED' | 'CONFLICT' | string;
export type QrPayloadKind = 'URL' | 'JSON' | 'GS1' | 'PRODUCT_CODE' | 'LOCATION' | 'TEXT' | string;
export type LabelFieldKey = 'productCode' | 'productName' | 'barcode' | 'lot' | 'serial' | 'quantity' | 'unit' | 'date' | 'supplier' | string;
export type AisrpGraphNodeType = 'PRODUCT' | 'BARCODE' | 'ALIAS' | 'SUPPLIER' | 'CATEGORY' | 'ATTRIBUTE' | string;
export type AisrpGraphRelationType = 'HAS_BARCODE' | 'HAS_ALIAS' | 'SUPPLIED_BY' | 'IN_CATEGORY' | 'HAS_ATTRIBUTE' | 'SIMILAR_TO' | string;

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Gs1ParsedData {
  raw?: string;
  rawAis?: Record<string, string>;
  gtin?: string;
  batchLot?: string;
  serial?: string;
  expiryDate?: string;
  productionDate?: string;
  quantity?: number;
  ais?: Record<string, string>;
  valid?: boolean;
  [key: string]: any;
}

export interface QrIntelligenceResult {
  raw?: string;
  rawValue?: string;
  kind: QrPayloadKind;
  valid?: boolean;
  allowAutoNavigate?: boolean;
  safeSummary?: string;
  stockCode?: string;
  extractedCode?: string;
  gs1?: Gs1ParsedData;
  fields?: Record<string, any>;
  confidence?: number;
  [key: string]: any;
}

export interface ExtractedLabelField {
  key?: LabelFieldKey;
  field?: LabelFieldKey;
  value?: string;
  originalText?: string;
  normalizedValue?: string;
  confidence: number;
  method?: any;
  validationStatus?: string;
  bbox?: BoundingBox;
  [key: string]: any;
}

export interface LabelUnderstandingResult {
  rawText: string;
  fields: ExtractedLabelField[];
  detectedCodes?: string[];
  confidence?: number;
  stockCode?: any;
  productName?: string;
  attributes?: Record<string, any>;
  [key: string]: any;
}

export interface ImageQualityReport {
  width: number;
  height: number;
  sharpnessScore?: number;
  brightnessScore?: number;
  contrastScore?: number;
  isBlurry?: boolean;
  isLowContrast?: boolean;
  needsEnhancement?: boolean;
  blurScore?: number;
  brightness?: number;
  contrast?: number;
  acceptable?: boolean;
  warnings?: string[];
  [key: string]: any;
}
