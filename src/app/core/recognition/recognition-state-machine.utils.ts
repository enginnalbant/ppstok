import type {
  ConfirmedAliasEntry,
  RecognitionHistoryEntry,
  RecognitionLifecycleState,
  UnifiedRecognitionResult
} from '../../models';
import { normalizeCodePreservingChars } from './weighted-ocr-distance.utils';

const ALLOWED_TRANSITIONS: Readonly<Record<RecognitionLifecycleState, readonly RecognitionLifecycleState[]>> = {
  INITIALIZING: ['READY', 'ERROR', 'PAUSED'],
  READY: ['CAPTURING', 'ANALYZING', 'MATCHING', 'PAUSED', 'ERROR'],
  CAPTURING: ['ANALYZING', 'BARCODE_DETECTED', 'TEXT_DETECTED', 'READY', 'PAUSED', 'ERROR'],
  ANALYZING: ['BARCODE_DETECTED', 'TEXT_DETECTED', 'MATCHING', 'UNMATCHED', 'ERROR', 'READY'],
  BARCODE_DETECTED: ['MATCHING', 'ANALYZING', 'READY', 'ERROR'],
  TEXT_DETECTED: ['MATCHING', 'READY', 'ERROR'],
  MATCHING: ['HIGH_CONFIDENCE', 'NEEDS_CONFIRMATION', 'UNMATCHED', 'ARCHIVED_MATCH', 'CONFLICT_DETECTED', 'ERROR'],
  HIGH_CONFIDENCE: ['COMMIT_PENDING', 'READY', 'PAUSED', 'MATCHING', 'ERROR'],
  NEEDS_CONFIRMATION: ['COMMIT_PENDING', 'HIGH_CONFIDENCE', 'UNMATCHED', 'READY', 'MATCHING', 'ERROR'],
  UNMATCHED: ['READY', 'CAPTURING', 'MATCHING', 'COMMIT_PENDING', 'ERROR'],
  ARCHIVED_MATCH: ['READY', 'CAPTURING', 'MATCHING', 'ERROR'],
  CONFLICT_DETECTED: ['NEEDS_CONFIRMATION', 'COMMIT_PENDING', 'READY', 'MATCHING', 'ERROR'],
  COMMIT_PENDING: ['COMMITTED', 'ERROR', 'NEEDS_CONFIRMATION'],
  COMMITTED: ['READY', 'CAPTURING', 'MATCHING', 'PAUSED'],
  ERROR: ['INITIALIZING', 'READY', 'CAPTURING', 'MATCHING', 'PAUSED'],
  PAUSED: ['READY', 'INITIALIZING', 'CAPTURING', 'ERROR']
};

export interface StateTransitionResult {
  allowed: boolean;
  state: RecognitionLifecycleState;
  reason?: string;
}

export function transitionRecognitionState(
  current: RecognitionLifecycleState,
  next: RecognitionLifecycleState
): StateTransitionResult {
  if (current === next) return { allowed: true, state: next };
  const valid = ALLOWED_TRANSITIONS[current]?.includes(next) ?? false;
  if (!valid) {
    return { allowed: false, state: current, reason: `Geçersiz tanıma durum geçişi: ${current} → ${next}` };
  }
  return { allowed: true, state: next };
}

export function canCommitRecognitionResult(result: UnifiedRecognitionResult | null, explicitlyConfirmed: boolean): {
  allowed: boolean;
  reason?: string;
} {
  if (!result) return { allowed: false, reason: 'Onaylanacak tanıma sonucu bulunamadı.' };
  if (result.decision === 'ARCHIVED_MATCH') {
    return { allowed: false, reason: 'Arşivlenmiş ürün kartı için doğrudan stok hareketi oluşturulamaz.' };
  }
  if (result.decision === 'INVALID_INPUT' || result.decision === 'LOW_CONFIDENCE_UNMATCHED') {
    return { allowed: false, reason: 'Eşleşmemiş veya geçersiz tanıma sonucu işleme alınamaz.' };
  }
  if (result.decision === 'AUTO_ACCEPT' && result.autoAccepted && result.winner) {
    return { allowed: true };
  }
  if (explicitlyConfirmed && result.candidates.length > 0) {
    return { allowed: true };
  }
  return { allowed: false, reason: 'Bu tanıma sonucu kullanıcı onayı gerektiriyor.' };
}

export interface RecognitionLearningStore {
  aliases: ConfirmedAliasEntry[];
  history: RecognitionHistoryEntry[];
}

const MAX_HISTORY_ENTRIES = 100;
const STORAGE_KEY = 'ppstok_recognition_learning_v1';

/**
 * Records ONLY explicitly user-confirmed alias mappings so unconfirmed OCR/AI predictions
 * can never self-reinforce into trusted aliases.
 */
export function recordVerifiedAliasLearning(
  existing: readonly ConfirmedAliasEntry[],
  params: { rawValue: string; partId: string; productCode: string; approvedBy: string; supplierId?: string; nowIso?: string }
): { aliases: ConfirmedAliasEntry[]; conflictPartId?: string; entry?: ConfirmedAliasEntry } {
  const normalizedValue = normalizeCodePreservingChars(params.rawValue);
  if (!normalizedValue || !params.partId) return { aliases: [...existing] };

  const conflict = existing.find(
    a => a.normalizedValue === normalizedValue && a.partId !== params.partId && (a.supplierId ?? '') === (params.supplierId ?? '')
  );
  if (conflict) return { aliases: [...existing], conflictPartId: conflict.partId };

  const nowIso = params.nowIso ?? new Date().toISOString();
  const match = existing.find(
    a => a.normalizedValue === normalizedValue && a.partId === params.partId && (a.supplierId ?? '') === (params.supplierId ?? '')
  );
  if (match) {
    const confirmCount = match.confirmCount + 1;
    const updated: ConfirmedAliasEntry = {
      ...match,
      confirmCount,
      trustLevel: confirmCount >= 3 ? 'repeatedly_validated' : match.trustLevel,
      updatedAt: nowIso
    };
    return { aliases: existing.map(a => (a.id === match.id ? updated : a)), entry: updated };
  }

  const entry: ConfirmedAliasEntry = {
    id: `alias_${params.partId}_${normalizedValue}`,
    rawValue: params.rawValue.trim(),
    normalizedValue,
    partId: params.partId,
    productCode: params.productCode,
    supplierId: params.supplierId,
    trustLevel: 'user_confirmed',
    confirmCount: 1,
    approvedBy: params.approvedBy || 'Envanter Yöneticisi',
    createdAt: nowIso,
    updatedAt: nowIso
  };
  return { aliases: [...existing, entry], entry };
}

export function appendBoundedRecognitionHistory(
  history: readonly RecognitionHistoryEntry[],
  entry: RecognitionHistoryEntry
): RecognitionHistoryEntry[] {
  return [entry, ...history].slice(0, MAX_HISTORY_ENTRIES);
}

export function loadRecognitionLearningStore(): RecognitionLearningStore {
  if (typeof localStorage === 'undefined') return { aliases: [], history: [] };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { aliases: [], history: [] };
    const parsed = JSON.parse(raw) as Partial<RecognitionLearningStore>;
    return {
      aliases: Array.isArray(parsed.aliases) ? parsed.aliases : [],
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY_ENTRIES) : []
    };
  } catch {
    return { aliases: [], history: [] };
  }
}

export function saveRecognitionLearningStore(store: RecognitionLearningStore): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      aliases: store.aliases,
      history: store.history.slice(0, MAX_HISTORY_ENTRIES)
    }));
  } catch {
    // Ignore quota errors
  }
}
