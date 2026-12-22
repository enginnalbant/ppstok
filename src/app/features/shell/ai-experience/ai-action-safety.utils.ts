export type AiBusinessActionStatus =
  | 'suggested'
  | 'draft'
  | 'pending-user-confirmation'
  | 'pending-approval'
  | 'authorized'
  | 'executing'
  | 'executed'
  | 'denied'
  | 'failed'
  | 'unknown-needs-reconciliation';

export interface AiActionParameterSnapshot {
  readonly toolId: string;
  readonly targetObject: string;
  readonly quantity?: number;
  readonly unit?: string;
  readonly currency?: string;
  readonly destination?: string;
  readonly expectedEffect: string;
  readonly businessScopeId: string;
}

export interface AiBusinessActionRecord {
  readonly actionId: string;
  readonly idempotencyKey: string;
  readonly correlationId: string;
  readonly status: AiBusinessActionStatus;
  readonly approvedSnapshot: AiActionParameterSnapshot;
  readonly approvedSnapshotHash: string;
  readonly serverVerified: boolean;
  readonly auditEventId?: string;
}

export function computeApprovalSnapshotHash(snapshot: AiActionParameterSnapshot): string {
  const canonical = JSON.stringify({
    toolId: snapshot.toolId,
    targetObject: snapshot.targetObject,
    quantity: snapshot.quantity ?? null,
    unit: snapshot.unit ?? null,
    currency: snapshot.currency ?? null,
    destination: snapshot.destination ?? null,
    expectedEffect: snapshot.expectedEffect,
    businessScopeId: snapshot.businessScopeId
  });
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function createPendingConfirmationAction(
  actionId: string,
  idempotencyKey: string,
  correlationId: string,
  snapshot: AiActionParameterSnapshot
): AiBusinessActionRecord {
  if (!idempotencyKey.trim() || !correlationId.trim()) {
    throw new Error('idempotencyKey ve correlationId zorunludur.');
  }
  return {
    actionId,
    idempotencyKey,
    correlationId,
    status: 'pending-user-confirmation',
    approvedSnapshot: { ...snapshot },
    approvedSnapshotHash: computeApprovalSnapshotHash(snapshot),
    serverVerified: false
  };
}

export function verifyApprovedParametersUnchanged(
  record: AiBusinessActionRecord,
  currentSnapshot: AiActionParameterSnapshot
): { valid: boolean; nextStatus: AiBusinessActionStatus; reason?: string } {
  const nextHash = computeApprovalSnapshotHash(currentSnapshot);
  if (nextHash !== record.approvedSnapshotHash) {
    return {
      valid: false,
      nextStatus: 'pending-user-confirmation',
      reason: 'Onaylanan parametreler değişti; önceki onay geçersiz sayıldı ve yeniden onay gerekir.'
    };
  }
  return { valid: true, nextStatus: record.status };
}

export function transitionActionStatus(
  record: AiBusinessActionRecord,
  nextStatus: AiBusinessActionStatus,
  meta: { serverVerified?: boolean; auditEventId?: string } = {}
): { allowed: boolean; record: AiBusinessActionRecord; reason?: string } {
  if (nextStatus === 'executed' && !meta.serverVerified) {
    return {
      allowed: false,
      record,
      reason: 'Sunucu yürütme doğrulaması olmadan executed durumu üretilemez.'
    };
  }
  if (record.status === 'unknown-needs-reconciliation' && nextStatus === 'executing') {
    return {
      allowed: false,
      record,
      reason: 'Bilinmeyen ağ sonucu kör yeniden denemeyle yürütülemez; önce sunucu durumu sorgulanmalıdır.'
    };
  }
  if (record.status === 'executed' || record.status === 'denied') {
    return {
      allowed: false,
      record,
      reason: `Sonlandırılmış durumdan (${record.status}) yeni geçiş yapılamaz.`
    };
  }
  return {
    allowed: true,
    record: {
      ...record,
      status: nextStatus,
      serverVerified: meta.serverVerified ?? record.serverVerified,
      auditEventId: meta.auditEventId ?? record.auditEventId
    }
  };
}
