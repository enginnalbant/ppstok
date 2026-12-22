import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyQrPayload,
  isAcceptedSequence,
  type PresenceSnapshot,
  stepPresenceState
} from '../engines/aisrp-capture-safety.utils';
import {
  canPromoteAliasToExactIndex,
  canPromoteEdgeRelation
} from '../../domain/product-intelligence/pi-edge-policy.utils';

describe('Intelligence Specs 01, 02 & 07 Compliance', () => {
  it('prevents stationary duplicate emits via ABSENT -> PRESENT_EMITTED -> REARMING -> ABSENT (Spec 01)', () => {
    let snap: PresenceSnapshot = { state: 'ABSENT', activeCode: null, absentFrames: 0 };

    // First sighting emits
    let step = stepPresenceState(snap, '8690123456789', 2);
    assert.equal(step.shouldEmit, true);
    assert.equal(step.next.state, 'PRESENT_EMITTED');
    snap = step.next;

    // Stationary repeated frame does NOT emit
    step = stepPresenceState(snap, '8690123456789', 2);
    assert.equal(step.shouldEmit, false);
    snap = step.next;

    // Single absent frame enters REARMING, returning same label still does NOT emit
    step = stepPresenceState(snap, null, 2);
    assert.equal(step.next.state, 'REARMING');
    step = stepPresenceState(step.next, '8690123456789', 2);
    assert.equal(step.shouldEmit, false);
    snap = step.next;

    // Two absent frames re-arm to ABSENT, next sighting emits again
    snap = stepPresenceState(snap, null, 2).next;
    snap = stepPresenceState(snap, null, 2).next;
    assert.equal(snap.state, 'ABSENT');
    assert.equal(stepPresenceState(snap, '8690123456789', 2).shouldEmit, true);
  });

  it('rejects stale or closed-session sequence numbers (Spec 01)', () => {
    assert.equal(isAcceptedSequence(false, 1, 2), false);
    assert.equal(isAcceptedSequence(true, 5, 5), false);
    assert.equal(isAcceptedSequence(true, 5, 4), false);
    assert.equal(isAcceptedSequence(true, 5, 6), true);
  });

  it('classifies QR payloads safely with autoNavigate always false (Spec 01)', () => {
    const url = classifyQrPayload('https://evil.example/phish');
    assert.equal(url.kind, 'EXTERNAL_URL');
    assert.equal(url.autoNavigate, false);
    assert.equal(url.requiresUserConfirmation, true);

    const internal = classifyQrPayload('INV-PA-SAC5');
    assert.equal(internal.kind, 'INTERNAL_ID');
    assert.equal(internal.autoNavigate, false);
    assert.equal(internal.requiresUserConfirmation, false);
  });

  it('blocks unsafe SIMILAR_TO -> SUBSTITUTE_FOR and unverified alias promotion (Spec 07)', () => {
    assert.equal(canPromoteEdgeRelation('SIMILAR_TO', 'SUBSTITUTE_FOR', { humanApproved: false, hasEvidence: true }).allowed, false);
    assert.equal(canPromoteEdgeRelation('SIMILAR_TO', 'SUBSTITUTE_FOR', { humanApproved: true, hasEvidence: false }).allowed, false);
    assert.equal(canPromoteEdgeRelation('SIMILAR_TO', 'SUBSTITUTE_FOR', { humanApproved: true, hasEvidence: true }).allowed, true);

    assert.equal(canPromoteAliasToExactIndex('PENDING', { hasCollision: false, regressionPassed: true, humanApproved: true }).allowed, false);
    assert.equal(canPromoteAliasToExactIndex('VERIFIED', { hasCollision: true, regressionPassed: true, humanApproved: true }).allowed, false);
    assert.equal(canPromoteAliasToExactIndex('VERIFIED', { hasCollision: false, regressionPassed: false, humanApproved: true }).allowed, false);
    assert.equal(canPromoteAliasToExactIndex('VERIFIED', { hasCollision: false, regressionPassed: true, humanApproved: true }).allowed, true);
  });
});
