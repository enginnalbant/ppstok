import type {
  AisrpFeedbackRecord, AisrpModelRegistryEntry, ProductIdentifierRecord, VerificationStatus
} from '../../../models';
import { normalizeProductName } from '../identity/normalizer.utils';
import { canonicalizeForScheme, validateActiveIdentifierUniqueness } from '../identity/identifier-registry.utils';

export interface FeedbackInput {
  tenantId: string;
  eventId?: string;
  originalInput: string;
  recognitionOutput: string;
  candidateProductIds: string[];
  selectedProductId?: string;
  correctedAttributes?: Record<string, string>;
  addedAlias?: string;
  modelVersion?: string;
  reason: string;
  verificationStatus?: VerificationStatus;
  timestamp?: string;
}

const REG_DATE = '2026-12-14T00:00:00.000Z';

export const DEFAULT_AISRP_MODELS: readonly AisrpModelRegistryEntry[] = [
  { id: 'barcode-native', name: 'Native BarcodeDetector', version: '1.0.0', runtime: 'native_api', task: 'barcode', status: 'active', active: true, updatedAt: REG_DATE },
  { id: 'barcode-zxing', name: 'ZXing Browser', version: '0.23.0', runtime: 'zxing_browser', task: 'qr_gs1', status: 'active', active: true, rollbackVersion: '0.22.0', updatedAt: REG_DATE },
  { id: 'ocr-paddle', name: 'PaddleOCR Industrial', version: '2.7.1', runtime: 'paddle_ocr', task: 'ocr_label', status: 'active', active: true, rollbackVersion: '2.6.0', updatedAt: REG_DATE },
  { id: 'embed-onnx-wasm', name: 'ONNX Runtime Web WASM', version: '1.19.0', runtime: 'onnx_wasm', task: 'embedding', status: 'active', active: true, rollbackVersion: '1.18.0', updatedAt: REG_DATE },
  { id: 'rerank-onnx-webgpu', name: 'ONNX Runtime WebGPU', version: '1.20.0', runtime: 'onnx_webgpu', task: 'reranker', status: 'shadow', active: false, rollbackVersion: '1.19.0', updatedAt: REG_DATE },
  { id: 'rerank-rust-native', name: 'Rust Native Engine', version: '1.1.0', runtime: 'rust_native', task: 'reranker', status: 'active', active: true, rollbackVersion: '1.0.0', updatedAt: REG_DATE }
];

function feedbackDedupeKey(input: {
  tenantId: string; eventId?: string; originalInput: string; selectedProductId?: string; addedAlias?: string;
}): string {
  if (input.eventId) return `evt:${input.tenantId}:${input.eventId}`;
  return [
    input.tenantId, normalizeProductName(input.originalInput),
    input.selectedProductId ?? '', normalizeProductName(input.addedAlias ?? '')
  ].join('|');
}

export function recordRecognitionFeedback(
  existing: readonly AisrpFeedbackRecord[],
  input: FeedbackInput
): { records: AisrpFeedbackRecord[]; record: AisrpFeedbackRecord; deduplicated: boolean } {
  const key = feedbackDedupeKey(input);
  const found = existing.find((rec) => feedbackDedupeKey(rec) === key);
  if (found) return { records: [...existing], record: found, deduplicated: true };
  const timestamp = input.timestamp ?? new Date().toISOString();
  const record: AisrpFeedbackRecord = {
    id: `fb-${input.tenantId}-${existing.length + 1}-${Date.parse(timestamp) || 0}`,
    tenantId: input.tenantId,
    eventId: input.eventId,
    originalInput: input.originalInput.trim(),
    recognitionOutput: input.recognitionOutput.trim(),
    candidateProductIds: [...input.candidateProductIds],
    selectedProductId: input.selectedProductId,
    correctedAttributes: input.correctedAttributes ? { ...input.correctedAttributes } : undefined,
    addedAlias: input.addedAlias?.trim() || undefined,
    verificationStatus: input.verificationStatus ?? 'pending',
    modelVersion: input.modelVersion ?? '1.1.0',
    timestamp,
    reason: input.reason
  };
  return { records: [...existing, record], record, deduplicated: false };
}

export function partitionFeedbackByVerification(
  records: readonly AisrpFeedbackRecord[]
): { verified: AisrpFeedbackRecord[]; pending: AisrpFeedbackRecord[]; rejected: AisrpFeedbackRecord[] } {
  return {
    verified: records.filter((r) => r.verificationStatus === 'verified'),
    pending: records.filter((r) => r.verificationStatus === 'pending'),
    rejected: records.filter((r) => r.verificationStatus === 'rejected')
  };
}

export function approveFeedbackRecord(
  records: readonly AisrpFeedbackRecord[],
  feedbackId: string
): AisrpFeedbackRecord[] {
  return records.map((rec) => (rec.id === feedbackId ? { ...rec, verificationStatus: 'verified' } : rec));
}

export function promoteApprovedFeedbackToAlias(
  feedback: AisrpFeedbackRecord,
  existingIdentifiers: readonly ProductIdentifierRecord[],
  nowIso = new Date().toISOString()
): { promoted: ProductIdentifierRecord | null; reason?: string } {
  if (feedback.verificationStatus !== 'verified') {
    return { promoted: null, reason: 'Only verified feedback can be promoted to an active alias' };
  }
  const rawAlias = (feedback.addedAlias ?? feedback.originalInput).trim();
  if (!feedback.selectedProductId || !rawAlias) {
    return { promoted: null, reason: 'Missing selectedProductId or alias value' };
  }
  const canonicalValue = canonicalizeForScheme('ALIAS', rawAlias);
  if (!canonicalValue) return { promoted: null, reason: 'Alias canonicalizes to empty value' };
  const candidate: ProductIdentifierRecord = {
    id: `pid-${feedback.tenantId}-${feedback.selectedProductId}-ALIAS-${canonicalValue}`,
    tenantId: feedback.tenantId, productId: feedback.selectedProductId, scheme: 'ALIAS',
    rawValue: rawAlias, canonicalValue, source: 'manual', verificationStatus: 'verified',
    isPrimary: false, isActive: true, createdAt: nowIso
  };
  const conflicts = validateActiveIdentifierUniqueness([...existingIdentifiers, candidate]);
  if (conflicts.some((c) => c.canonicalValue === canonicalValue && c.tenantId === feedback.tenantId)) {
    return { promoted: null, reason: 'Active tenant alias uniqueness conflict detected' };
  }
  return { promoted: candidate };
}

export function rollbackModelVersion(
  registry: readonly AisrpModelRegistryEntry[],
  modelId: string,
  nowIso = new Date().toISOString()
): { registry: AisrpModelRegistryEntry[]; rolledBack: AisrpModelRegistryEntry | null } {
  let rolledBack: AisrpModelRegistryEntry | null = null;
  const next = registry.map((entry) => {
    if (entry.id !== modelId || !entry.rollbackVersion) return entry;
    rolledBack = {
      ...entry, version: entry.rollbackVersion, rollbackVersion: entry.version,
      status: 'rolled_back', active: true, updatedAt: nowIso
    };
    return rolledBack;
  });
  return { registry: next, rolledBack };
}
