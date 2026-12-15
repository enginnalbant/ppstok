import type { DuplicatePolicy, ProductResolutionResult, RecognitionEvent, ScanSessionItem, ScanSessionMode, ScanSessionRecord, ScanSessionState } from '../../../models';

export interface CreateScanSessionOptions { id?: string; tenantId?: string; mode?: ScanSessionMode; duplicatePolicy?: DuplicatePolicy; nowIso?: string; }
export type SessionRejectionReason = 'stale_sequence' | 'mismatched_event_id' | 'duplicate_event_id' | 'session_completed';
export interface ApplyRecognitionOutcome { session: ScanSessionRecord; applied: boolean; rejectionReason?: SessionRejectionReason; duplicateSuppressed: boolean; affectedItem?: ScanSessionItem; }
export interface ResolveItemPayload { productId: string; productCode: string; productName: string; unit?: string; explanation?: string; }

const VALID_TRANSITIONS: Record<ScanSessionState, readonly ScanSessionState[]> = {
  IDLE: ['INITIALIZING', 'ACTIVE', 'REVIEW', 'IDLE'],
  INITIALIZING: ['ACTIVE', 'PAUSED', 'IDLE'],
  ACTIVE: ['PAUSED', 'RECOGNIZING', 'RESOLVING', 'MATCHED', 'UNRESOLVED', 'REVIEW', 'READY_FOR_OPERATION', 'IDLE'],
  PAUSED: ['ACTIVE', 'REVIEW', 'READY_FOR_OPERATION', 'IDLE'],
  RECOGNIZING: ['RESOLVING', 'MATCHED', 'UNRESOLVED', 'ACTIVE', 'PAUSED', 'IDLE'],
  RESOLVING: ['MATCHED', 'UNRESOLVED', 'ACTIVE', 'PAUSED', 'IDLE'],
  MATCHED: ['ACTIVE', 'PAUSED', 'RECOGNIZING', 'RESOLVING', 'MATCHED', 'UNRESOLVED', 'REVIEW', 'READY_FOR_OPERATION', 'IDLE'],
  UNRESOLVED: ['ACTIVE', 'PAUSED', 'RECOGNIZING', 'RESOLVING', 'MATCHED', 'UNRESOLVED', 'REVIEW', 'READY_FOR_OPERATION', 'IDLE'],
  REVIEW: ['ACTIVE', 'PAUSED', 'READY_FOR_OPERATION', 'COMPLETED', 'IDLE'],
  READY_FOR_OPERATION: ['REVIEW', 'ACTIVE', 'COMPLETED', 'IDLE'],
  COMPLETED: ['COMPLETED']
};

export function isValidSessionTransition(from: ScanSessionState, to: ScanSessionState): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export function createScanSession(options: CreateScanSessionOptions = {}): ScanSessionRecord {
  const nowIso = options.nowIso ?? new Date().toISOString();
  return {
    id: options.id ?? `aisrp-sess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    tenantId: options.tenantId ?? 'default', mode: options.mode ?? 'single', state: 'IDLE',
    duplicatePolicy: options.duplicatePolicy ?? 'quantity_accumulation',
    createdAt: nowIso, updatedAt: nowIso, lastSequence: 0, processedEventIds: [], events: [], items: []
  };
}

export function transitionSessionState(session: ScanSessionRecord, nextState: ScanSessionState, nowIso = new Date().toISOString()): ScanSessionRecord {
  if (!isValidSessionTransition(session.state, nextState)) return session;
  return { ...session, state: nextState, updatedAt: nowIso, completedAt: nextState === 'COMPLETED' ? (session.completedAt ?? nowIso) : session.completedAt };
}

function buildItem(event: RecognitionEvent, res: ProductResolutionResult, qty: number, serial: string | undefined, nowIso: string): ScanSessionItem {
  const matched = (res.status === 'exact_match' || (res.status === 'probable_match' && res.confidence >= 0.88)) && Boolean(res.matchedProductId);
  return {
    id: `sitem-${event.eventId}`, productId: matched ? res.matchedProductId : undefined,
    productCode: res.matchedProductCode ?? res.candidate?.productCode ?? event.normalizedValue ?? event.rawValue,
    productName: res.matchedProductName ?? res.candidate?.productName ?? 'Tanımlanmamış Ürün',
    quantity: qty, unit: res.candidate?.unit ?? event.label?.unit ?? 'Adet', serialNumbers: serial ? [serial] : [],
    batchNumber: event.gs1?.batchLot ?? event.label?.batchNumber, expirationDate: event.gs1?.expirationDate ?? event.label?.expDate,
    resolutionStatus: res.status, confidence: res.confidence, lastEventId: event.eventId, scannedAt: nowIso, matchExplanation: res.explanation, resolution: res
  };
}

export function applyRecognitionResult(
  session: ScanSessionRecord, event: RecognitionEvent, resolution: ProductResolutionResult, nowIso = new Date().toISOString()
): ApplyRecognitionOutcome {
  if (session.state === 'COMPLETED') return { session, applied: false, rejectionReason: 'session_completed', duplicateSuppressed: false };
  if (resolution.eventId !== event.eventId) return { session, applied: false, rejectionReason: 'mismatched_event_id', duplicateSuppressed: false };
  if (session.processedEventIds.includes(event.eventId)) return { session, applied: false, rejectionReason: 'duplicate_event_id', duplicateSuppressed: false };
  if (event.sequence < session.lastSequence || (session.events.length > 0 && event.sequence <= session.lastSequence)) {
    return { session, applied: false, rejectionReason: 'stale_sequence', duplicateSuppressed: false };
  }
  const serial = event.gs1?.serialNumber ?? event.label?.serialNumber;
  const addQty = Math.max(1, event.gs1?.quantity ?? 1);
  const isMatched = (resolution.status === 'exact_match' || (resolution.status === 'probable_match' && resolution.confidence >= 0.88)) && Boolean(resolution.matchedProductId);
  const items = [...session.items];
  let duplicateSuppressed = false;
  let affectedItem: ScanSessionItem | undefined;

  if (isMatched && resolution.matchedProductId) {
    const pid = resolution.matchedProductId;
    if (session.duplicatePolicy === 'serialized_item') {
      const dup = serial ? items.find(i => i.productId === pid && i.serialNumbers.includes(serial)) : undefined;
      if (dup) { duplicateSuppressed = true; affectedItem = dup; }
      else { affectedItem = buildItem(event, resolution, 1, serial, nowIso); items.push(affectedItem); }
    } else {
      const idx = items.findIndex(i => i.productId === pid);
      if (idx < 0) { affectedItem = buildItem(event, resolution, addQty, serial, nowIso); items.push(affectedItem); }
      else if (session.duplicatePolicy === 'unique_product') { duplicateSuppressed = true; affectedItem = items[idx]; }
      else {
        const cur = items[idx];
        const serials = serial && !cur.serialNumbers.includes(serial) ? [...cur.serialNumbers, serial] : cur.serialNumbers;
        affectedItem = {
          ...cur, quantity: cur.quantity + addQty, serialNumbers: serials,
          batchNumber: event.gs1?.batchLot ?? event.label?.batchNumber ?? cur.batchNumber,
          expirationDate: event.gs1?.expirationDate ?? event.label?.expDate ?? cur.expirationDate,
          confidence: resolution.confidence, lastEventId: event.eventId, scannedAt: nowIso, matchExplanation: resolution.explanation, resolution
        };
        items[idx] = affectedItem;
      }
    }
  } else if (resolution.status !== 'invalid_input') {
    affectedItem = buildItem(event, resolution, addQty, serial, nowIso);
    items.push(affectedItem);
  }

  const next: ScanSessionRecord = {
    ...session, state: isMatched ? 'MATCHED' : 'UNRESOLVED', updatedAt: nowIso,
    lastSequence: Math.max(session.lastSequence, event.sequence),
    processedEventIds: [...session.processedEventIds, event.eventId],
    events: [...session.events, event], items, lastResolution: resolution
  };
  return { session: next, applied: true, duplicateSuppressed, affectedItem };
}

export function updateSessionItemQuantity(session: ScanSessionRecord, itemId: string, quantity: number, nowIso = new Date().toISOString()): ScanSessionRecord {
  if (!Number.isFinite(quantity)) return session;
  const items = quantity <= 0 ? session.items.filter(i => i.id !== itemId) : session.items.map(i => (i.id === itemId ? { ...i, quantity: Math.round(quantity * 1000) / 1000 } : i));
  return { ...session, items, updatedAt: nowIso };
}

export function removeSessionItem(session: ScanSessionRecord, itemId: string, nowIso = new Date().toISOString()): ScanSessionRecord {
  return { ...session, items: session.items.filter(i => i.id !== itemId), updatedAt: nowIso };
}

export function undoLastScan(session: ScanSessionRecord, nowIso = new Date().toISOString()): ScanSessionRecord {
  if (session.events.length === 0) return session;
  const lastEvt = session.events[session.events.length - 1];
  const delta = session.duplicatePolicy === 'serialized_item' ? 1 : Math.max(1, lastEvt.gs1?.quantity ?? 1);
  const serial = lastEvt.gs1?.serialNumber ?? lastEvt.label?.serialNumber;
  const items = session.items.flatMap(item => {
    if (item.lastEventId !== lastEvt.eventId) return [item];
    const nextQty = item.quantity - delta;
    return nextQty > 0 ? [{ ...item, quantity: nextQty, serialNumbers: serial ? item.serialNumbers.filter(s => s !== serial) : item.serialNumbers }] : [];
  });
  return { ...session, events: session.events.slice(0, -1), items, state: items.length > 0 ? 'ACTIVE' : 'IDLE', updatedAt: nowIso };
}

export function mergeDuplicateSessionItems(session: ScanSessionRecord, nowIso = new Date().toISOString()): ScanSessionRecord {
  const merged = new Map<string, ScanSessionItem>();
  const unresolved: ScanSessionItem[] = [];
  for (const item of session.items) {
    if (!item.productId) { unresolved.push(item); continue; }
    const existing = merged.get(item.productId);
    if (!existing) { merged.set(item.productId, { ...item, serialNumbers: [...item.serialNumbers] }); continue; }
    merged.set(item.productId, {
      ...existing, quantity: existing.quantity + item.quantity, serialNumbers: Array.from(new Set([...existing.serialNumbers, ...item.serialNumbers])),
      batchNumber: item.batchNumber ?? existing.batchNumber, expirationDate: item.expirationDate ?? existing.expirationDate, lastEventId: item.lastEventId, scannedAt: item.scannedAt
    });
  }
  return { ...session, items: [...Array.from(merged.values()), ...unresolved], updatedAt: nowIso };
}

export function resolveUnresolvedItem(session: ScanSessionRecord, itemId: string, resolved: ResolveItemPayload, nowIso = new Date().toISOString()): ScanSessionRecord {
  const updated: ScanSessionRecord = {
    ...session, updatedAt: nowIso,
    items: session.items.map(i => i.id !== itemId ? i : { ...i, productId: resolved.productId, productCode: resolved.productCode, productName: resolved.productName, unit: resolved.unit ?? i.unit, resolutionStatus: 'exact_match', confidence: 1, matchExplanation: resolved.explanation ?? 'Operatör doğrulaması ile eşleştirildi.' })
  };
  return session.duplicatePolicy === 'quantity_accumulation' ? mergeDuplicateSessionItems(updated, nowIso) : updated;
}

export function exportSessionAsJson(session: ScanSessionRecord): string { return JSON.stringify(session, null, 2); }

export function restoreSessionFromJson(json: string): ScanSessionRecord | null {
  try {
    const p = JSON.parse(json) as Partial<ScanSessionRecord> | null;
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || typeof p.tenantId !== 'string' || typeof p.lastSequence !== 'number' || !Array.isArray(p.items) || !Array.isArray(p.events) || !Array.isArray(p.processedEventIds) || !p.state || !(p.state in VALID_TRANSITIONS)) return null;
    return p as ScanSessionRecord;
  } catch { return null; }
}
