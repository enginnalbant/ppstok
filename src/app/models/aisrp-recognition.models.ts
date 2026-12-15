export type AisrpInputChannel =
  | 'camera'
  | 'barcode'
  | 'qr'
  | 'ocr'
  | 'label'
  | 'hid'
  | 'manual'
  | 'image';

export type BarcodeSymbology =
  | 'EAN_8'
  | 'EAN_13'
  | 'UPC_A'
  | 'UPC_E'
  | 'CODE_128'
  | 'CODE_39'
  | 'ITF'
  | 'ITF_14'
  | 'GS1_128'
  | 'GS1_DATAMATRIX'
  | 'DATA_MATRIX'
  | 'QR_CODE'
  | 'PDF417'
  | 'AZTEC'
  | 'UNKNOWN';

export type QrPayloadKind =
  | 'plain_text'
  | 'stock_code'
  | 'product_url'
  | 'gs1_digital_link'
  | 'structured_json'
  | 'aurolis_internal'
  | 'unknown';

export interface Gs1ParsedData {
  gtin?: string;
  batchLot?: string;
  expirationDate?: string;
  manufacturingDate?: string;
  serialNumber?: string;
  quantity?: number;
  rawAis: Record<string, string>;
}

export interface QrIntelligenceResult {
  kind: QrPayloadKind;
  rawValue: string;
  valid: boolean;
  allowAutoNavigate: false;
  safeSummary: string;
  stockCode?: string;
  domainHost?: string;
  gs1?: Gs1ParsedData;
  structuredData?: Record<string, string | number | boolean | null>;
  reason?: string;
}

export interface BarcodeValidationResult {
  valid: boolean;
  symbology: BarcodeSymbology;
  rawValue: string;
  canonicalValue: string;
  checkDigitValid: boolean;
  gs1?: Gs1ParsedData;
  reason?: string;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type LabelFieldKey =
  | 'stockCode'
  | 'productName'
  | 'brand'
  | 'mpn'
  | 'model'
  | 'dimensions'
  | 'material'
  | 'surface'
  | 'unit'
  | 'packagingQty'
  | 'batchNumber'
  | 'serialNumber'
  | 'mfgDate'
  | 'expDate'
  | 'barcode'
  | 'qr';

export interface ExtractedLabelField {
  field: LabelFieldKey;
  originalText: string;
  normalizedValue: string;
  boundingBox?: BoundingBox;
  confidence: number;
  method: 'regex' | 'heuristic' | 'gs1' | 'barcode' | 'qr' | 'ocr_ai';
  validationStatus: 'pending' | 'verified' | 'rejected';
}

export interface LabelUnderstandingResult {
  rawText: string;
  fields: ExtractedLabelField[];
  stockCode?: string;
  productName?: string;
  barcodeValue?: string;
  brand?: string;
  mpn?: string;
  model?: string;
  dimensions?: string;
  material?: string;
  surface?: string;
  unit?: string;
  packagingQty?: number;
  batchNumber?: string;
  serialNumber?: string;
  mfgDate?: string;
  expDate?: string;
  barcodeData?: BarcodeValidationResult;
  qrData?: QrIntelligenceResult;
  qualityScore: number;
  attributes: Record<string, string>;
}

export interface ImageQualityReport {
  width: number;
  height: number;
  sharpnessScore: number;
  brightnessScore: number;
  contrastScore: number;
  isBlurry: boolean;
  isLowContrast: boolean;
  needsEnhancement: boolean;
}

export interface RecognitionEvent {
  readonly eventId: string;
  readonly sessionId: string;
  readonly sequence: number;
  readonly source: AisrpInputChannel;
  readonly rawValue: string;
  readonly normalizedValue?: string;
  readonly format?: BarcodeSymbology | string;
  readonly confidence?: number;
  readonly timestamp: number;
  readonly gs1?: Gs1ParsedData;
  readonly qr?: QrIntelligenceResult;
  readonly label?: LabelUnderstandingResult;
  readonly decodeDurationMs?: number;
}
