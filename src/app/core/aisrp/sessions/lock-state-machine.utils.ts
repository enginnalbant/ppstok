/**
 * Deterministic Single-Product Lock State Machine & Stale-Session Epoch Guard (Phase VII).
 * States: READY -> RECOGNIZING -> MATCH_FOUND -> LOCK_PENDING -> LOCKED -> UNLOCKED -> READY / ERROR.
 * Guarantees locked products cannot be overwritten by subsequent frames and stale async OCR results
 * from prior sessions/unlocks are safely discarded.
 */
import type { StokKarti } from '../../../models';
import type { VisualMatchStage } from '../recognition/visual-stock-matcher.utils';

export type LockMachineState =
  | 'READY'
  | 'RECOGNIZING'
  | 'MATCH_FOUND'
  | 'LOCK_PENDING'
  | 'LOCKED'
  | 'UNLOCKED'
  | 'ERROR';

export type LockSource = 'auto' | 'operator_confirmed';

export interface LockMachineSnapshot {
  readonly state: LockMachineState;
  readonly sessionEpoch: number;
  readonly lockedProduct: StokKarti | null;
  readonly lockSource: LockSource | null;
  readonly matchedStage: VisualMatchStage | null;
  readonly eventId: string | null;
  readonly lockedAt: number;
  readonly errorMessage: string | null;
}

export function createLockMachine(sessionEpoch = 1): LockMachineSnapshot {
  return {
    state: 'READY',
    sessionEpoch,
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

export function transitionToRecognizing(snap: LockMachineSnapshot): LockMachineSnapshot {
  if (snap.state === 'LOCKED') return snap;
  return { ...snap, state: 'RECOGNIZING', errorMessage: null };
}

export function transitionToMatchFound(
  snap: LockMachineSnapshot,
  matchedStage: VisualMatchStage,
  eventId: string
): LockMachineSnapshot {
  if (snap.state === 'LOCKED') return snap;
  return { ...snap, state: 'MATCH_FOUND', matchedStage, eventId, errorMessage: null };
}

export function transitionToLockPending(snap: LockMachineSnapshot): LockMachineSnapshot {
  if (snap.state === 'LOCKED') return snap;
  return { ...snap, state: 'LOCK_PENDING' };
}

/**
 * Deterministically locks a resolved product. Once LOCKED, subsequent frames CANNOT overwrite
 * the locked product until unlockLockMachine() is explicitly invoked.
 */
export function transitionToLocked(
  snap: LockMachineSnapshot,
  product: StokKarti,
  source: LockSource,
  matchedStage: VisualMatchStage,
  eventId: string,
  now = Date.now()
): { snapshot: LockMachineSnapshot; changed: boolean } {
  if (snap.state === 'LOCKED' && snap.lockedProduct) {
    return { snapshot: snap, changed: false };
  }
  return {
    changed: true,
    snapshot: {
      state: 'LOCKED',
      sessionEpoch: snap.sessionEpoch,
      lockedProduct: product,
      lockSource: source,
      matchedStage,
      eventId,
      lockedAt: now,
      errorMessage: null,
    },
  };
}

/** Unlocks the current product, increments sessionEpoch to invalidate in-flight OCR, and returns to READY. */
export function unlockLockMachine(snap: LockMachineSnapshot): LockMachineSnapshot {
  return createLockMachine(snap.sessionEpoch + 1);
}

export function transitionToLockError(snap: LockMachineSnapshot, errorMessage: string): LockMachineSnapshot {
  if (snap.state === 'LOCKED') return snap;
  return { ...snap, state: 'ERROR', errorMessage };
}
