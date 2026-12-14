import type { ScanPresenceState } from '../../../models';

export interface PresenceConfig {
  absentFramesToRearm?: number;
}

export type PresenceTransitionReason =
  | 'new_presence'
  | 'switched_target'
  | 'rearmed_presentation'
  | 'same_item_suppressed'
  | 'empty_frame'
  | 'rearmed_to_absent';

export interface PresenceDecision {
  state: ScanPresenceState;
  shouldEmit: boolean;
  reason: PresenceTransitionReason;
  signature: string | null;
}

export const DEFAULT_ABSENT_FRAMES_TO_REARM = 3;

export function normalizePresenceSignature(rawValue: string, format?: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return '';
  return format ? `${format.trim().toUpperCase()}::${trimmed}` : trimmed;
}

export function createPresenceState(): ScanPresenceState {
  return {
    phase: 'ABSENT',
    activeSignature: null,
    lastEmittedAt: 0,
    absentFrameStreak: 0,
    suppressedCount: 0
  };
}

export function resetPresenceState(): ScanPresenceState {
  return createPresenceState();
}

export function observeFrameDetection(
  state: ScanPresenceState,
  rawSignature: string,
  now = Date.now(),
  config?: PresenceConfig
): PresenceDecision {
  const signature = rawSignature.trim();
  if (!signature) return observeEmptyFrame(state, config);

  // Case 1: Fresh presentation from ABSENT state
  if (state.phase === 'ABSENT' || !state.activeSignature) {
    const next: ScanPresenceState = {
      phase: 'PRESENT_EMITTED',
      activeSignature: signature,
      lastEmittedAt: now,
      absentFrameStreak: 0,
      suppressedCount: state.suppressedCount
    };
    return {
      state: next,
      shouldEmit: true,
      reason: state.lastEmittedAt > 0 ? 'rearmed_presentation' : 'new_presence',
      signature
    };
  }

  // Case 2: Same product remains in frame -> suppress without re-emitting
  if (state.activeSignature === signature) {
    const next: ScanPresenceState = {
      phase: 'PRESENT_EMITTED',
      activeSignature: signature,
      lastEmittedAt: state.lastEmittedAt,
      absentFrameStreak: 0,
      suppressedCount: state.suppressedCount + 1
    };
    return {
      state: next,
      shouldEmit: false,
      reason: 'same_item_suppressed',
      signature
    };
  }

  // Case 3: Different product enters frame -> emit IMMEDIATELY (no global cooldown)
  const next: ScanPresenceState = {
    phase: 'PRESENT_EMITTED',
    activeSignature: signature,
    lastEmittedAt: now,
    absentFrameStreak: 0,
    suppressedCount: state.suppressedCount
  };
  return {
    state: next,
    shouldEmit: true,
    reason: 'switched_target',
    signature
  };
}

export function observeEmptyFrame(
  state: ScanPresenceState,
  config?: PresenceConfig
): PresenceDecision {
  const threshold = Math.max(1, Math.floor(config?.absentFramesToRearm ?? DEFAULT_ABSENT_FRAMES_TO_REARM));
  if (state.phase === 'ABSENT' && !state.activeSignature) {
    return { state, shouldEmit: false, reason: 'empty_frame', signature: null };
  }

  const streak = state.absentFrameStreak + 1;
  if (streak >= threshold) {
    const next: ScanPresenceState = {
      phase: 'ABSENT',
      activeSignature: null,
      lastEmittedAt: state.lastEmittedAt,
      absentFrameStreak: 0,
      suppressedCount: state.suppressedCount
    };
    return { state: next, shouldEmit: false, reason: 'rearmed_to_absent', signature: null };
  }

  const next: ScanPresenceState = {
    ...state,
    phase: 'REARMING',
    absentFrameStreak: streak
  };
  return { state: next, shouldEmit: false, reason: 'empty_frame', signature: state.activeSignature };
}
