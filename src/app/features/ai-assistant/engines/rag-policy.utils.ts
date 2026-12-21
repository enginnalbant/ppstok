import type { RagDocumentRecord } from '../../../models';

export interface RagSearchPolicy {
  scopeId?: string;
  role?: string;
  verifiedOnly?: boolean;
  maxAgeHours?: number;
  nowIso?: string;
  excludeSuperseded?: boolean;
}

export const DEFAULT_RAG_ALLOWED_ROLES: readonly string[] = [
  'viewer',
  'operator',
  'procurement_manager',
  'finance_manager',
  'admin'
];

export function passesRagPolicy(doc: RagDocumentRecord, policy?: RagSearchPolicy): boolean {
  if (doc['verificationStatus'] === 'REJECTED') return false;
  if (!policy) return true;
  if (policy.verifiedOnly && doc['verificationStatus'] !== 'VERIFIED') return false;
  if (policy.excludeSuperseded !== false && doc['superseded'] === true) return false;
  if (policy.scopeId && (doc['scopeId'] || 'default') !== policy.scopeId) return false;
  if (policy.role && policy.role !== 'admin') {
    const allowed: string[] = Array.isArray(doc['allowedRoles']) ? doc['allowedRoles'] : [];
    if (allowed.length > 0 && !allowed.includes(policy.role)) return false;
  }
  const nowMs = policy.nowIso ? Date.parse(policy.nowIso) : Date.now();
  if (doc['expiresAt']) {
    const expMs = Date.parse(String(doc['expiresAt']));
    if (Number.isFinite(expMs) && expMs <= nowMs) return false;
  }
  if (policy.maxAgeHours !== undefined && doc['createdAt']) {
    const createdMs = Date.parse(String(doc['createdAt']));
    if (Number.isFinite(createdMs) && nowMs - createdMs > policy.maxAgeHours * 3_600_000) return false;
  }
  return true;
}
