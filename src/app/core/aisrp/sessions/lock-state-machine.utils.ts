/**
 * Central Scan Lifecycle & Deterministic Single-Product Lock State Machine (Sections 3.2 & 3.4).
 * Controls atomic attemptId + sessionEpoch invalidation so delayed OCR/decode results
 * can never mutate a newer or paused session.
 */
import type { StokKarti } from '../../../models';
import type { VisualMatchStage } from '../recognition/visual-stock-matcher.utils';

export type ScanLifecycleState =
  | 'IDLE'
  | 'SCANNING'
  | 'CAPTURING'
  | 'RECOGNIZING'
  | 'PRODUCT_DETECTED'
  | 'RESOLVING'
  | 'REVIEW_REQUIRED'
  | 'SINGLE_RESULT_OPEN'
  | 'WAITING_FOR_NEXT_PRODUCT'
  | 'PAUSED'
  | 'ERROR';

export type LockMachineState = 'READY' | 'RECOGNIZING' | 'MATCH_FOUND' | 'LOCK_PENDING' | 'LOCKED' | 'UNLOCKED' | 'ERROR';
export type LockSource = 'auto' | 'operator_confirmed';

export interface LockMachineSnapshot {
  readonly state: LockMachineState;
  readonly lifecycle: ScanLifecycleState;
  readonly sessionEpoch: number;
  readonly activeAttemptId: string | null;
  readonly attemptSeq: number;
  readonly lockedProduct: StokKarti | null;
  readonly lockSource: LockSource | null;
  readonly matchedStage: VisualMatchStage | null;
  readonly eventId: string | null;
  readonly lockedAt: number;
  readonly errorMessage: string | null;
}

export function createLockMachine(sessionEpoch = 1, lifecycle: ScanLifecycleState = 'IDLE'): LockMachineSnapshot {
  return {
    state: 'READY',
    lifecycle,
    sessionEpoch,
    activeAttemptId: null,
    attemptSeq: 0,
    lockedProduct: null,
    lockSource: null,
    matchedStage: null,
    eventId: null,
    lockedAt: 0,
    errorMessage: null,
  };
}

export function isSessionEpochCurrent(snap: LockMachineSnapshot, capturedEpoch: number): boolean {
  return snap.sessionEpoch === capturedEpoch;
}

export function isAttemptCurrent(snap: LockMachineSnapshot, attemptId: string | null, capturedEpoch: number): boolean {
  return snap.sessionEpoch === capturedEpoch && Boolean(attemptId) && snap.activeAttemptId === attemptId;
}

export function canStartRecognitionAttempt(snap: LockMachineSnapshot): boolean {
  if (snap.state === 'LOCKED') return false;
  return snap.lifecycle === 'SCANNING' || snap.lifecycle === 'WAITING_FOR_NEXT_PRODUCT';
}

export function beginRecognitionAttempt(snap: LockMachineSnapshot): { snapshot: LockMachineSnapshot; attemptId: string } {
  const nextSeq = snap.attemptSeq + 1;
  const attemptId = `att-${snap.sessionEpoch}-${nextSeq}`;
  return {
    attemptId,
    snapshot: { ...snap, state: 'RECOGNIZING', lifecycle: 'RECOGNIZING', activeAttemptId: attemptId, attemptSeq: nextSeq, errorMessage: null },
  };
}

export function transitionLifecycle(snap: LockMachineSnapshot, lifecycle: ScanLifecycleState, clearAttempt = false): LockMachineSnapshot {
  return { ...snap, lifecycle, activeAttemptId: clearAttempt ? null : snap.activeAttemptId };
}

export function transitionToRecognizing(snap: LockMachineSnapshot): LockMachineSnapshot {
  if (snap.state === 'LOCKED') return snap;
  return beginRecognitionAttempt(snap).snapshot;
}

export function transitionToMatchFound(snap: LockMachineSnapshot, matchedStage: VisualMatchStage, eventId: string): LockMachineSnapshot {
  if (snap.state === 'LOCKED') return snap;
  return { ...snap, state: 'MATCH_FOUND', lifecycle: 'PRODUCT_DETECTED', matchedStage, eventId, errorMessage: null };
}

export function transitionToLockPending(snap: LockMachineSnapshot): LockMachineSnapshot {
  if (snap.state === 'LOCKED') return snap;
  return { ...snap, state: 'LOCK_PENDING', lifecycle: 'RESOLVING' };
}

export function transitionToLocked(
  snap: LockMachineSnapshot, product: StokKarti, source: LockSource, matchedStage: VisualMatchStage, eventId: string, now = Date.now()
): { snapshot: LockMachineSnapshot; changed: boolean } {
  if (snap.state === 'LOCKED' && snap.lockedProduct) return { snapshot: snap, changed: false };
  return {
    changed: true,
    snapshot: {
      ...snap, state: 'LOCKED', lifecycle: 'SINGLE_RESULT_OPEN', activeAttemptId: null,
      lockedProduct: product, lockSource: source, matchedStage, eventId, lockedAt: now, errorMessage: null,
    },
  };
}

/** Unlocks the product, increments sessionEpoch to invalidate in-flight attempts, and returns to SCANNING. */
export function unlockLockMachine(snap: LockMachineSnapshot, nextLifecycle: ScanLifecycleState = 'SCANNING'): LockMachineSnapshot {
  return createLockMachine(snap.sessionEpoch + 1, nextLifecycle);
}

export function transitionToLockError(snap: LockMachineSnapshot, errorMessage: string): LockMachineSnapshot {
  if (snap.state === 'LOCKED') return snap;
  return { ...snap, state: 'ERROR', lifecycle: 'ERROR', activeAttemptId: null, errorMessage };
}
