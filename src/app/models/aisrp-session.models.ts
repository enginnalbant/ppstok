import type { ProductResolutionResult, ResolutionStatus } from './aisrp-identity.models';
import type { RecognitionEvent } from './aisrp-recognition.models';

export type ScanSessionMode = 'single' | 'sequential';

export type ScanSessionState =
  | 'IDLE'
  | 'INITIALIZING'
  | 'ACTIVE'
  | 'PAUSED'
  | 'RECOGNIZING'
  | 'RESOLVING'
  | 'MATCHED'
  | 'UNRESOLVED'
  | 'REVIEW'
  | 'READY_FOR_OPERATION'
  | 'COMPLETED';

export type DuplicatePolicy = 'quantity_accumulation' | 'unique_product' | 'serialized_item';

export type ScanPresencePhase = 'ABSENT' | 'PRESENT_EMITTED' | 'REARMING';

export interface ScanPresenceState {
  phase: ScanPresencePhase;
  activeSignature: string | null;
  lastEmittedAt: number;
  absentFrameStreak: number;
  suppressedCount: number;
}

export interface ScanSessionItem {
  id: string;
  productId?: string;
  productCode: string;
  productName: string;
  quantity: number;
  unit: string;
  serialNumbers: string[];
  batchNumber?: string;
  expirationDate?: string;
  resolutionStatus: ResolutionStatus;
  confidence: number;
  lastEventId: string;
  scannedAt: string;
  matchExplanation: string;
  resolution?: ProductResolutionResult;
}

export interface ScanSessionRecord {
  id: string;
  tenantId: string;
  mode: ScanSessionMode;
  state: ScanSessionState;
  duplicatePolicy: DuplicatePolicy;
  createdAt: string;
  updatedAt: string;
  lastSequence: number;
  processedEventIds: string[];
  events: RecognitionEvent[];
  items: ScanSessionItem[];
  lastResolution?: ProductResolutionResult;
  draftOperationType?: 'RECEIVE' | 'ISSUE' | 'ADJUST' | 'TRANSFER';
  completedAt?: string;
}

export interface AisrpTelemetrySpan {
  name: string;
  durationMs: number;
  timestamp: number;
  attributes: Record<string, string | number | boolean>;
}

export interface AisrpTelemetrySnapshot {
  cameraInitMs: number;
  avgDecodeMs: number;
  avgExactLookupMs: number;
  avgAiResolveMs: number;
  totalEvents: number;
  exactMatches: number;
  probableMatches: number;
  ambiguousMatches: number;
  unmatched: number;
  invalidInputs: number;
  duplicateSuppressed: number;
  staleEventsRejected: number;
  feedbackCount: number;
  offlinePendingOps: number;
  recentSpans: AisrpTelemetrySpan[];
}

export interface AisrpModelRegistryEntry {
  id: string;
  name: string;
  version: string;
  runtime: 'native_api' | 'zxing_browser' | 'onnx_wasm' | 'onnx_webgpu' | 'rust_native' | 'paddle_ocr';
  task: 'barcode' | 'qr_gs1' | 'ocr_label' | 'embedding' | 'reranker';
  status: 'active' | 'shadow' | 'rolled_back' | 'disabled';
  active: boolean;
  rollbackVersion?: string;
  updatedAt: string;
}

export interface AisrpLocalCatalogEntry {
  productId: string;
  productCode: string;
  productName: string;
  barcode?: string;
  sku?: string;
  category?: string;
  unit: string;
  safetyStock: number;
  initialQty: number;
  aliases: string[];
  updatedAt: string;
}
