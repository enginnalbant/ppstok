/**
 * Client async write state, offline capability matrix & queue replay authorization
 * (Client Platform Specs 01 §5 & 03 §3-§5; Delivery Spec 06 §5).
 */

export type TransactionalWriteState = 'idle' | 'submitting' | 'succeeded' | 'failed' | 'conflict';
export type OfflineQueueState = 'DRAFT' | 'QUEUED' | 'SYNCING' | 'COMMITTED' | 'CONFLICT' | 'REJECTED' | 'EXPIRED';

export type OfflineOperationKind =
  | 'BROWSE_CATALOGUE'
  | 'SEARCH_IDENTITY'
  | 'CREATE_MOVEMENT_RECEIPT'
  | 'REVERSE_RECEIPT'
  | 'RECORD_PAYMENT'
  | 'FINALIZE_FINANCIAL_DOC'
  | 'APPROVE_ACTION'
  | 'DISPLAY_PREFERENCES';

export type OfflineBehavior = 'ALLOW_CACHED' | 'QUEUE_WITH_IDEMPOTENCY' | 'ALLOW_LOCAL' | 'BLOCK';

export const OFFLINE_CAPABILITY_MATRIX: Readonly<Record<OfflineOperationKind, OfflineBehavior>> = {
  BROWSE_CATALOGUE: 'ALLOW_CACHED',
  SEARCH_IDENTITY: 'ALLOW_CACHED',
  CREATE_MOVEMENT_RECEIPT: 'QUEUE_WITH_IDEMPOTENCY',
  REVERSE_RECEIPT: 'BLOCK',
  RECORD_PAYMENT: 'BLOCK',
  FINALIZE_FINANCIAL_DOC: 'BLOCK',
  APPROVE_ACTION: 'BLOCK',
  DISPLAY_PREFERENCES: 'ALLOW_LOCAL'
};

export function evaluateOfflineCapability(op: OfflineOperationKind): {
  readonly behavior: OfflineBehavior;
  readonly allowedOffline: boolean;
  readonly reason?: string;
} {
  const behavior = OFFLINE_CAPABILITY_MATRIX[op];
  if (behavior === 'BLOCK') {
    return {
      behavior,
      allowedOffline: false,
      reason: `'${op}' işlemi çevrimdışı ortamda yasaktır; yetkili sunucu bağlantısı gerekir (Spec 03 §3).`
    };
  }
  return { behavior, allowedOffline: true };
}

export interface ReplayAuthInput {
  readonly hasActiveSession: boolean;
  readonly membershipActive: boolean;
  readonly commandScopeId: string;
  readonly activeScopeId: string;
  readonly rolePermitted: boolean;
  readonly schemaVersion: number;
  readonly supportedSchemaVersion: number;
  readonly idempotencyKey: string;
}

export function validateQueueReplayAuthorization(input: ReplayAuthInput): {
  readonly allowed: boolean;
  readonly code?: 'AUTH_REQUIRED' | 'MEMBERSHIP_REVOKED' | 'SCOPE_MISMATCH' | 'PERMISSION_DENIED' | 'SCHEMA_MISMATCH' | 'MISSING_IDEMPOTENCY_KEY';
} {
  if (!input.hasActiveSession) return { allowed: false, code: 'AUTH_REQUIRED' };
  if (!input.membershipActive) return { allowed: false, code: 'MEMBERSHIP_REVOKED' };
  if (!input.commandScopeId || input.commandScopeId !== input.activeScopeId) return { allowed: false, code: 'SCOPE_MISMATCH' };
  if (!input.rolePermitted) return { allowed: false, code: 'PERMISSION_DENIED' };
  if (input.schemaVersion !== input.supportedSchemaVersion) return { allowed: false, code: 'SCHEMA_MISMATCH' };
  if (!input.idempotencyKey.trim()) return { allowed: false, code: 'MISSING_IDEMPOTENCY_KEY' };
  return { allowed: true };
}

export function isTransactionalWriteFinal(state: TransactionalWriteState): boolean {
  return state === 'succeeded' || state === 'failed' || state === 'conflict';
}
