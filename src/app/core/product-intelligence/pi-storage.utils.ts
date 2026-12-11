import type {
  PiAuditEvent,
  PiCategoryNode,
  PiCategoryVersionSnapshot,
  PiFeedbackEvent,
  PiPolicyConfig,
  PiTerminologyRule,
  PiVerifiedExample
} from '../../models';

const STORAGE_KEY = 'aurolis_pi_workspace_v1';

export interface PiPersistedState {
  categories: PiCategoryNode[];
  snapshots: PiCategoryVersionSnapshot[];
  policy: PiPolicyConfig;
  terminology: PiTerminologyRule[];
  feedback: PiFeedbackEvent[];
  verifiedExamples: PiVerifiedExample[];
  rejectedKeys: string[];
  auditEvents: PiAuditEvent[];
  apiEndpointUrl: string;
}

export function loadPiState(): Partial<PiPersistedState> | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PiPersistedState>;
  } catch {
    return null;
  }
}

export function savePiState(state: PiPersistedState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function createAuditEntry(
  seq: number,
  action: string,
  targetId: string,
  detail: string,
  ruleVersion: string,
  actorRole: PiAuditEvent['actorRole'] = 'TAXONOMY_GOVERNOR'
): PiAuditEvent {
  return {
    id: `aud-${String(seq).padStart(4, '0')}`,
    action,
    actor: actorRole === 'SYSTEM' ? 'Aurolis Engine' : 'Engin Nalbant',
    actorRole,
    targetId,
    detail,
    modelVersion: 'pi-rust-hybrid-v1.0.0',
    ruleVersion,
    timestamp: new Date().toISOString()
  };
}
