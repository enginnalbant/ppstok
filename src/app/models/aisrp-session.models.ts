import type { AisrpInputChannel } from './aisrp.models';
import type { ProductResolutionResult } from './aisrp-catalog.models';
import type { RecognitionEvent } from './aisrp-recognition.models';
import type { DuplicatePolicy, DuplicateScanPolicy } from './inventory.models';

export type ScanSessionMode = 'single' | 'sequential';
export type ScanSessionState = 'OPEN' | 'PAUSED' | 'COMPLETED' | 'CANCELLED' | string;

export interface ScanPresenceState {
  phase: string;
  activeSignature: string | null;
  lastEmittedAt: number;
  absentFrameStreak: number;
  suppressedCount: number;
  [key: string]: any;
}

export interface ScanSessionItem {
  id: string;
  partId?: string;
  productId?: any;
  productCode: string;
  productName: string;
  quantity: number;
  unit?: any;
  serialNumbers?: string[];
  batchNumber?: any;
  expirationDate?: any;
  resolutionStatus?: string;
  scanCount?: number;
  lastScannedAt?: string;
  scannedAt?: string;
  lastEventId?: any;
  matchExplanation?: any;
  resolution?: ProductResolutionResult;
  confidence?: number;
  [key: string]: any;
}

export interface ScanSessionRecord {
  id: string;
  tenantId?: string;
  mode: ScanSessionMode;
  state: ScanSessionState;
  duplicatePolicy?: DuplicatePolicy | DuplicateScanPolicy;
  startedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  endedAt?: string;
  lastSequence?: number;
  processedEventIds?: string[];
  events?: RecognitionEvent[];
  items: ScanSessionItem[];
  [key: string]: any;
}

export interface AisrpFeedbackRecord {
  id: string;
  tenantId: string;
  eventId?: string;
  recognitionId?: string;
  originalInput: string;
  recognitionOutput?: string;
  candidateProductIds?: string[];
  selectedProductId?: string;
  addedAlias?: string;
  correctedAttributes?: Record<string, string>;
  reason?: string;
  rawInput?: string;
  predictedCode?: string;
  acceptedCode?: string;
  accepted?: boolean;
  timestamp?: string;
  [key: string]: any;
}

export interface AisrpModelRegistryEntry {
  id: string;
  name: string;
  version: string;
  channel?: AisrpInputChannel;
  active?: boolean;
  [key: string]: any;
}

export interface AisrpTelemetrySpan {
  name: string;
  durationMs: number;
  ok?: boolean;
  timestamp?: string | number;
  [key: string]: any;
}

export interface AisrpTelemetrySnapshot {
  cameraInitMs?: number;
  avgDecodeMs?: number;
  avgExactLookupMs?: number;
  avgAiResolveMs?: number;
  totalEvents?: number;
  exactMatches?: number;
  probableMatches?: number;
  ambiguousMatches?: number;
  totalScans?: number;
  autoMatchRate?: number;
  avgLatencyMs?: number;
  recentSpans?: AisrpTelemetrySpan[];
  spans?: AisrpTelemetrySpan[];
  [key: string]: any;
}
