/**
 * AISRP capture presence state machine, sequence guard & QR payload safety
 * (Intelligence Specs 01 §3, §5, §7 & 02 §2).
 */

export type PresenceState = 'ABSENT' | 'PRESENT_EMITTED' | 'REARMING';

export interface PresenceSnapshot {
  readonly state: PresenceState;
  readonly activeCode: string | null;
  readonly absentFrames: number;
}

export interface PresenceStepResult {
  readonly next: PresenceSnapshot;
  readonly shouldEmit: boolean;
}

export function stepPresenceState(
  current: PresenceSnapshot,
  observedCode: string | null,
  minAbsentFrames = 3
): PresenceStepResult {
  const code = observedCode ? observedCode.trim() : '';
  const threshold = Math.max(1, minAbsentFrames);

  if (!code) {
    if (current.state === 'ABSENT') return { next: current, shouldEmit: false };
    const absentFrames = current.absentFrames + 1;
    if (absentFrames >= threshold) {
      return { next: { state: 'ABSENT', activeCode: null, absentFrames: 0 }, shouldEmit: false };
    }
    return { next: { state: 'REARMING', activeCode: current.activeCode, absentFrames }, shouldEmit: false };
  }

  // Same stationary label: never re-emit until label leaves frame for minAbsentFrames.
  if (current.activeCode === code && (current.state === 'PRESENT_EMITTED' || current.state === 'REARMING')) {
    return { next: { state: 'PRESENT_EMITTED', activeCode: code, absentFrames: 0 }, shouldEmit: false };
  }

  // Distinct label or freshly re-armed frame: emit immediately and lock on active code.
  return { next: { state: 'PRESENT_EMITTED', activeCode: code, absentFrames: 0 }, shouldEmit: true };
}

export function isAcceptedSequence(
  sessionActive: boolean,
  lastSequence: number,
  incomingSequence: number
): boolean {
  if (!sessionActive) return false;
  if (!Number.isInteger(incomingSequence) || incomingSequence <= 0) return false;
  return incomingSequence > lastSequence;
}

export type QrPayloadKind = 'INTERNAL_ID' | 'EXTERNAL_URL' | 'PLAIN_TEXT' | 'UNKNOWN';

export interface QrSafetyClassification {
  readonly kind: QrPayloadKind;
  readonly normalized: string;
  readonly autoNavigate: false;
  readonly requiresUserConfirmation: boolean;
}

export function classifyQrPayload(raw: string): QrSafetyClassification {
  const normalized = (raw || '').trim();
  if (!normalized) {
    return { kind: 'UNKNOWN', normalized: '', autoNavigate: false, requiresUserConfirmation: false };
  }
  if (/^(INV-PA-|PPSTOK:)/i.test(normalized)) {
    return { kind: 'INTERNAL_ID', normalized, autoNavigate: false, requiresUserConfirmation: false };
  }
  if (/^https?:\/\//i.test(normalized)) {
    return { kind: 'EXTERNAL_URL', normalized, autoNavigate: false, requiresUserConfirmation: true };
  }
  if (/^[a-z]+:/i.test(normalized)) {
    return { kind: 'UNKNOWN', normalized, autoNavigate: false, requiresUserConfirmation: true };
  }
  return { kind: 'PLAIN_TEXT', normalized, autoNavigate: false, requiresUserConfirmation: false };
}
