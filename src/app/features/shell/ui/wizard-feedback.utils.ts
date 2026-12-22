export type WizardOperationCategory = 'inventory-movement' | 'receiving' | 'finance-approval';

export interface WizardStepDef {
  readonly id: string;
  readonly title: string;
  readonly validate: (draft: Record<string, unknown>) => readonly string[];
}

export interface WizardRuntimeState {
  readonly steps: readonly WizardStepDef[];
  readonly activeIndex: number;
  readonly draft: Record<string, unknown>;
  readonly stepErrors: readonly string[];
  readonly submitting: boolean;
  readonly idempotencyKey: string;
  readonly operationCategory: WizardOperationCategory;
}

export interface WizardSubmitDecision {
  readonly allowed: boolean;
  readonly mode: 'execute-online' | 'queue-offline' | 'blocked';
  readonly reason?: string;
  readonly correlationId: string;
}

export function createWizardState(
  steps: readonly WizardStepDef[],
  operationCategory: WizardOperationCategory,
  idempotencyKey: string,
  initialDraft: Record<string, unknown> = {}
): WizardRuntimeState {
  return { steps, activeIndex: 0, draft: { ...initialDraft }, stepErrors: [], submitting: false, idempotencyKey, operationCategory };
}

export function updateWizardDraft(state: WizardRuntimeState, patch: Record<string, unknown>): WizardRuntimeState {
  return { ...state, draft: { ...state.draft, ...patch }, stepErrors: [] };
}

export function advanceWizardStep(state: WizardRuntimeState): WizardRuntimeState {
  const current = state.steps[state.activeIndex];
  if (!current) return state;
  const errors = current.validate(state.draft);
  if (errors.length > 0) return { ...state, stepErrors: errors };
  const nextIndex = Math.min(state.steps.length - 1, state.activeIndex + 1);
  return { ...state, activeIndex: nextIndex, stepErrors: [] };
}

export function retreatWizardStep(state: WizardRuntimeState): WizardRuntimeState {
  return { ...state, activeIndex: Math.max(0, state.activeIndex - 1), stepErrors: [] };
}

export function evaluateWizardSubmission(
  state: WizardRuntimeState,
  isOnline: boolean,
  hasPermission: boolean
): WizardSubmitDecision {
  const correlationId = `op-${state.idempotencyKey}`;
  if (state.submitting) {
    return { allowed: false, mode: 'blocked', reason: 'İşlem zaten gönderiliyor; çift kayıt engellendi.', correlationId };
  }
  if (!hasPermission) {
    return { allowed: false, mode: 'blocked', reason: 'Yetki iptal edildi; taslak yerel olarak korundu.', correlationId };
  }
  for (const step of state.steps) {
    const errs = step.validate(state.draft);
    if (errs.length > 0) {
      return { allowed: false, mode: 'blocked', reason: `${step.title}: ${errs[0]}`, correlationId };
    }
  }
  if (!isOnline) {
    if (state.operationCategory === 'finance-approval') {
      return { allowed: false, mode: 'blocked', reason: 'Finans/onay işlemleri çevrimdışı modda engellenmiştir.', correlationId };
    }
    return { allowed: true, mode: 'queue-offline', reason: 'Stok işlemi çevrimdışı kuyruğa alınacak.', correlationId };
  }
  return { allowed: true, mode: 'execute-online', correlationId };
}
