import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ProductResolutionResult, RecognitionEvent } from '../../../models';
import {
  createPresenceState,
  normalizePresenceSignature,
  observeEmptyFrame,
  observeFrameDetection,
  resetPresenceState
} from '../sessions/presence-fsm.utils';
import {
  applyRecognitionResult,
  createScanSession,
  exportSessionAsJson,
  isValidSessionTransition,
  mergeDuplicateSessionItems,
  removeSessionItem,
  resolveUnresolvedItem,
  restoreSessionFromJson,
  transitionSessionState,
  undoLastScan,
  updateSessionItemQuantity
} from '../sessions/session-engine.utils';
import {
  createTelemetrySnapshot,
  recordCameraInitMetric,
  recordDuplicateSuppressed,
  recordFeedbackMetric,
  recordResolutionMetric,
  recordSpan,
  recordStaleRejected
} from '../sessions/telemetry.utils';

function makeEvent(seq: number, eventId: string, rawValue: string, extra?: Partial<RecognitionEvent>): RecognitionEvent {
  return {
    eventId,
    sessionId: 'sess-1',
    sequence: seq,
    source: 'barcode',
    rawValue,
    normalizedValue: rawValue,
    timestamp: 1000 + seq * 10,
    ...extra
  };
}

function makeMatch(eventId: string, productId: string, productCode: string, status: ProductResolutionResult['status'] = 'exact_match'): ProductResolutionResult {
  return {
    eventId,
    status,
    confidence: status === 'exact_match' ? 1 : 0.78,
    matchedProductId: status === 'exact_match' || status === 'probable_match' ? productId : undefined,
    matchedProductCode: productCode,
    matchedProductName: `Product ${productCode}`,
    matchStage: 'exact_identifier',
    competingCandidates: [],
    evidences: [],
    aiUsed: status !== 'exact_match',
    indexPath: status === 'exact_match' ? 'exact' : 'hybrid_ai',
    latencyMs: 2.5,
    explanation: `Matched ${productCode}`
  };
}

describe('AISRP Presence FSM', () => {
  it('emits Product A once, suppresses continuous frames, and switches immediately to Product B', () => {
    let state = createPresenceState();
    const sigA = normalizePresenceSignature('4006381333931', 'EAN_13');
    const sigB = normalizePresenceSignature('96385074', 'EAN_8');

    const d1 = observeFrameDetection(state, sigA, 1000);
    assert.equal(d1.shouldEmit, true);
    assert.equal(d1.reason, 'new_presence');
    assert.equal(d1.state.phase, 'PRESENT_EMITTED');
    state = d1.state;

    const d2 = observeFrameDetection(state, sigA, 1120);
    assert.equal(d2.shouldEmit, false);
    assert.equal(d2.reason, 'same_item_suppressed');
    assert.equal(d2.state.suppressedCount, 1);
    state = d2.state;

    // Immediate switch to Product B without any global cooldown
    const d3 = observeFrameDetection(state, sigB, 1130);
    assert.equal(d3.shouldEmit, true);
    assert.equal(d3.reason, 'switched_target');
    assert.equal(d3.state.activeSignature, sigB);
  });

  it('rearms after N absent frames and emits fresh presentation when Product A returns', () => {
    let state = createPresenceState();
    const d1 = observeFrameDetection(state, 'SKU-A', 1000);
    state = d1.state;

    // 2 empty frames -> REARMING (not yet ABSENT)
    let e = observeEmptyFrame(state);
    assert.equal(e.state.phase, 'REARMING');
    assert.equal(e.state.absentFrameStreak, 1);
    state = observeEmptyFrame(e.state).state;
    assert.equal(state.phase, 'REARMING');
    assert.equal(state.absentFrameStreak, 2);

    // Brief return before threshold still suppresses same item
    const jitter = observeFrameDetection(state, 'SKU-A', 1200);
    assert.equal(jitter.shouldEmit, false);
    assert.equal(jitter.state.absentFrameStreak, 0);
    state = jitter.state;

    // 3 consecutive empty frames -> ABSENT
    state = observeEmptyFrame(state).state;
    state = observeEmptyFrame(state).state;
    e = observeEmptyFrame(state);
    assert.equal(e.reason, 'rearmed_to_absent');
    assert.equal(e.state.phase, 'ABSENT');
    assert.equal(e.state.activeSignature, null);

    // Re-presenting Product A now emits a fresh presentation event
    const dFresh = observeFrameDetection(e.state, 'SKU-A', 2000);
    assert.equal(dFresh.shouldEmit, true);
    assert.equal(dFresh.reason, 'rearmed_presentation');
    assert.equal(resetPresenceState().phase, 'ABSENT');
  });
});

describe('AISRP Scan Session State Machine', () => {
  it('supports full 11-state lifecycle and enforces monotonic sequence & eventId idempotency', () => {
    let sess = createScanSession({ id: 'sess-1', mode: 'sequential', duplicatePolicy: 'quantity_accumulation' });
    assert.equal(sess.state, 'IDLE');
    sess = transitionSessionState(sess, 'INITIALIZING');
    sess = transitionSessionState(sess, 'ACTIVE');
    sess = transitionSessionState(sess, 'RECOGNIZING');
    sess = transitionSessionState(sess, 'RESOLVING');
    assert.equal(sess.state, 'RESOLVING');

    const ev5 = makeEvent(5, 'evt-5', '4006381333931');
    const out5 = applyRecognitionResult(sess, ev5, makeMatch('evt-5', 'p1', 'PRD-001'));
    assert.equal(out5.applied, true);
    assert.equal(out5.session.state, 'MATCHED');
    assert.equal(out5.session.lastSequence, 5);
    sess = out5.session;

    // Stale lower sequence rejected (0 stale overwrites)
    const stale = applyRecognitionResult(sess, makeEvent(4, 'evt-4', '96385074'), makeMatch('evt-4', 'p2', 'PRD-002'));
    assert.equal(stale.applied, false);
    assert.equal(stale.rejectionReason, 'stale_sequence');
    assert.equal(stale.session.items.length, 1);

    // Mismatched eventId rejected
    const mismatch = applyRecognitionResult(sess, makeEvent(6, 'evt-6', '96385074'), makeMatch('evt-999', 'p2', 'PRD-002'));
    assert.equal(mismatch.applied, false);
    assert.equal(mismatch.rejectionReason, 'mismatched_event_id');

    // Duplicate eventId rejected (idempotent)
    const dup = applyRecognitionResult(sess, makeEvent(7, 'evt-5', '4006381333931'), makeMatch('evt-5', 'p1', 'PRD-001'));
    assert.equal(dup.applied, false);
    assert.equal(dup.rejectionReason, 'duplicate_event_id');

    sess = transitionSessionState(sess, 'PAUSED');
    sess = transitionSessionState(sess, 'REVIEW');
    sess = transitionSessionState(sess, 'READY_FOR_OPERATION');
    sess = transitionSessionState(sess, 'COMPLETED');
    assert.equal(sess.state, 'COMPLETED');
    assert.ok(sess.completedAt);
    assert.equal(isValidSessionTransition('COMPLETED', 'ACTIVE'), false);
  });

  it('implements quantity_accumulation, unique_product, and serialized_item duplicate policies', () => {
    // 1. quantity_accumulation
    let acc = createScanSession({ id: 'sess-1', duplicatePolicy: 'quantity_accumulation' });
    acc = applyRecognitionResult(acc, makeEvent(1, 'e1', 'A'), makeMatch('e1', 'p1', 'PRD-A')).session;
    const acc2 = applyRecognitionResult(acc, makeEvent(2, 'e2', 'A'), makeMatch('e2', 'p1', 'PRD-A'));
    assert.equal(acc2.duplicateSuppressed, false);
    assert.equal(acc2.session.items.length, 1);
    assert.equal(acc2.session.items[0].quantity, 2);

    // 2. unique_product
    let uniq = createScanSession({ id: 'sess-1', duplicatePolicy: 'unique_product' });
    uniq = applyRecognitionResult(uniq, makeEvent(1, 'u1', 'A'), makeMatch('u1', 'p1', 'PRD-A')).session;
    const uniq2 = applyRecognitionResult(uniq, makeEvent(2, 'u2', 'A'), makeMatch('u2', 'p1', 'PRD-A'));
    assert.equal(uniq2.applied, true);
    assert.equal(uniq2.duplicateSuppressed, true);
    assert.equal(uniq2.session.items[0].quantity, 1);

    // 3. serialized_item
    let ser = createScanSession({ id: 'sess-1', duplicatePolicy: 'serialized_item' });
    const s1 = makeEvent(1, 's1', 'A', { gs1: { serialNumber: 'SN-001', rawAis: { '21': 'SN-001' } } });
    const s2 = makeEvent(2, 's2', 'A', { gs1: { serialNumber: 'SN-002', rawAis: { '21': 'SN-002' } } });
    const sDup = makeEvent(3, 's3', 'A', { gs1: { serialNumber: 'SN-001', rawAis: { '21': 'SN-001' } } });
    ser = applyRecognitionResult(ser, s1, makeMatch('s1', 'p1', 'PRD-A')).session;
    ser = applyRecognitionResult(ser, s2, makeMatch('s2', 'p1', 'PRD-A')).session;
    assert.equal(ser.items.length, 2);
    assert.deepEqual(ser.items.map(i => i.serialNumbers[0]), ['SN-001', 'SN-002']);
    const dupRes = applyRecognitionResult(ser, sDup, makeMatch('s3', 'p1', 'PRD-A'));
    assert.equal(dupRes.duplicateSuppressed, true);
    assert.equal(dupRes.session.items.length, 2);
  });

  it('supports undo, edit quantity, remove, resolve unresolved, merge, export, and restore', () => {
    let sess = createScanSession({ id: 'sess-1', duplicatePolicy: 'quantity_accumulation' });
    sess = applyRecognitionResult(sess, makeEvent(1, 'e1', 'A'), makeMatch('e1', 'p1', 'PRD-A')).session;
    sess = applyRecognitionResult(sess, makeEvent(2, 'e2', 'UNKNOWN-X'), makeMatch('e2', '', 'UNKNOWN-X', 'unmatched')).session;
    assert.equal(sess.state, 'UNRESOLVED');
    assert.equal(sess.items.length, 2);

    // Resolve unresolved item to p1 -> merges cleanly under quantity_accumulation
    const unresolvedId = sess.items[1].id;
    sess = resolveUnresolvedItem(sess, unresolvedId, { productId: 'p1', productCode: 'PRD-A', productName: 'Product A' });
    assert.equal(sess.items.length, 1);
    assert.equal(sess.items[0].quantity, 2);

    // Edit quantity & export/restore roundtrip
    sess = updateSessionItemQuantity(sess, sess.items[0].id, 5);
    assert.equal(sess.items[0].quantity, 5);
    const json = exportSessionAsJson(sess);
    const restored = restoreSessionFromJson(json);
    assert.ok(restored);
    assert.equal(restored.items[0].quantity, 5);
    assert.equal(restoreSessionFromJson('{bad json'), null);

    // Undo and remove
    let ser = createScanSession({ id: 'sess-2', duplicatePolicy: 'serialized_item' });
    ser = applyRecognitionResult(ser, makeEvent(1, 'm1', 'A'), makeMatch('m1', 'p1', 'PRD-A')).session;
    ser = applyRecognitionResult(ser, makeEvent(2, 'm2', 'A'), makeMatch('m2', 'p1', 'PRD-A')).session;
    assert.equal(mergeDuplicateSessionItems(ser).items[0].quantity, 2);
    ser = undoLastScan(ser);
    assert.equal(ser.items.length, 1);
    ser = removeSessionItem(ser, ser.items[0].id);
    assert.equal(ser.items.length, 0);
  });
});

describe('AISRP Telemetry Collector', () => {
  it('accumulates spans, rolling averages, duplicate/stale/camera/feedback counters', () => {
    let snap = createTelemetrySnapshot();
    snap = recordCameraInitMetric(snap, 180, 'native');
    snap = recordResolutionMetric(snap, makeMatch('e1', 'p1', 'PRD-A', 'exact_match'), 12);
    snap = recordResolutionMetric(snap, makeMatch('e2', 'p2', 'PRD-B', 'probable_match'), 20);
    snap = recordDuplicateSuppressed(snap, 2);
    snap = recordStaleRejected(snap, 1);
    snap = recordFeedbackMetric(snap, 3);
    snap = recordSpan(snap, 'aisrp.custom', 5.5, { ok: true }, 3);

    assert.equal(snap.cameraInitMs, 180);
    assert.equal(snap.totalEvents, 2);
    assert.equal(snap.exactMatches, 1);
    assert.equal(snap.probableMatches, 1);
    assert.equal(snap.avgDecodeMs, 16);
    assert.equal(snap.duplicateSuppressed, 2);
    assert.equal(snap.staleEventsRejected, 1);
    assert.equal(snap.feedbackCount, 1);
    assert.equal(snap.offlinePendingOps, 3);
    assert.equal(snap.recentSpans.length, 3);
    assert.equal(snap.recentSpans[2].name, 'aisrp.custom');
  });
});
