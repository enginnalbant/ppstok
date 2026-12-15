import type { DuplicateScanPolicy } from '../../../models';

export type { DuplicateScanPolicy };

export const DEFAULT_DUPLICATE_WINDOW_MS = 1500;
export const MIN_DUPLICATE_WINDOW_MS = 0;
export const MAX_DUPLICATE_WINDOW_MS = 10000;

export interface DuplicateGuardState {
  lastCode: string;
  lastAcceptedAtMs: number;
  repeatCount: number;
}

export interface DuplicateGuardSettings {
  duplicateWindowMs?: number;
  duplicatePolicy?: DuplicateScanPolicy;
}

export type DuplicateGuardAction = 'accept' | 'ignore' | 'warn' | 'confirm';

export interface DuplicateEvaluationResult {
  action: DuplicateGuardAction;
  nextState: DuplicateGuardState;
  repeatCount: number;
  remainingMs: number;
  code: string;
}

export function createInitialDuplicateState(): DuplicateGuardState {
  return { lastCode: '', lastAcceptedAtMs: 0, repeatCount: 0 };
}

export function clampDuplicateWindowMs(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULT_DUPLICATE_WINDOW_MS;
  return Math.max(MIN_DUPLICATE_WINDOW_MS, Math.min(MAX_DUPLICATE_WINDOW_MS, Math.round(raw)));
}

export function normalizeDuplicatePolicy(raw?: DuplicateScanPolicy): DuplicateScanPolicy {
  return raw === 'warn' || raw === 'confirm' || raw === 'ignore' ? raw : 'ignore';
}

/**
 * Pure duplicate-scan guard evaluator.
 * Within duplicateWindowMs of the last accepted scan for the same code (case-insensitive):
 * - 'ignore': drops silently
 * - 'warn': drops and reports repeat count for transient amber warning
 * - 'confirm': holds for explicit user confirmation ("Tekrar ekle?")
 * Outside the window, or when a different code arrives, accepts and resets repeat count.
 */
export function evaluateDuplicate(
  state: DuplicateGuardState,
  code: string,
  now: number,
  settings: DuplicateGuardSettings
): DuplicateEvaluationResult {
  const clean = (code || '').trim();
  if (!clean) {
    return { action: 'ignore', nextState: state, repeatCount: 0, remainingMs: 0, code: '' };
  }

  const windowMs = clampDuplicateWindowMs(settings.duplicateWindowMs);
  const policy = normalizeDuplicatePolicy(settings.duplicatePolicy);
  const sameCode = Boolean(state.lastCode) && state.lastCode.toLowerCase() === clean.toLowerCase();
  const elapsed = now - state.lastAcceptedAtMs;

  if (windowMs > 0 && sameCode && elapsed >= 0 && elapsed < windowMs) {
    const repeatCount = state.repeatCount + 1;
    return {
      action: policy,
      nextState: { ...state, repeatCount },
      repeatCount,
      remainingMs: Math.max(0, windowMs - elapsed),
      code: clean
    };
  }

  return {
    action: 'accept',
    nextState: { lastCode: clean, lastAcceptedAtMs: now, repeatCount: 0 },
    repeatCount: 0,
    remainingMs: 0,
    code: clean
  };
}
