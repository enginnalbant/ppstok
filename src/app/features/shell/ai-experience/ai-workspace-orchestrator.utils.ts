import { evaluateAccess, type AccessContext } from '../../../core/domain/access-control.utils';
import { WORKSPACE_APP_CATALOG } from '../logic/workspace-app-catalog.utils';
import { detectPromptInjection } from '../ui/ai-suggestion.utils';

export type WorkspaceIntentKind =
  | 'openApp'
  | 'focusWindow'
  | 'splitWindows'
  | 'applyViewPreset'
  | 'setDensity'
  | 'openCommand'
  | 'createDraft';

export interface WorkspaceIntentProposal {
  readonly intentId: string;
  readonly kind: WorkspaceIntentKind;
  readonly workspaceId: string;
  readonly businessScopeId: string;
  readonly expectedStateVersion: number;
  readonly expiresAtMs: number;
  readonly source: string;
  readonly reason: string;
  readonly previewSummary: string;
  readonly appIds?: readonly string[];
  readonly windowId?: string;
  readonly presetId?: string;
  readonly density?: 'standard' | 'compact';
  readonly commandId?: string;
  readonly draftPayload?: Readonly<Record<string, unknown>>;
}

export interface WorkspaceIntentContext {
  readonly activeWorkspaceId: string;
  readonly activeBusinessScopeId: string;
  readonly currentStateVersion: number;
  readonly nowMs: number;
  readonly isOnline: boolean;
  readonly userConfirmed: boolean;
  readonly access: AccessContext;
}

export interface WorkspaceIntentDecision {
  readonly allowed: boolean;
  readonly requiresPreviewRefresh: boolean;
  readonly requiresConfirmation: boolean;
  readonly riskLevel: 'low-ui' | 'high-domain';
  readonly reason?: string;
}

const VALID_APP_IDS = new Set(WORKSPACE_APP_CATALOG.map(a => a.id));
const APP_BY_ID = new Map(WORKSPACE_APP_CATALOG.map(a => [a.id, a]));
const ALLOWED_INTENT_KINDS = new Set<WorkspaceIntentKind>([
  'openApp', 'focusWindow', 'splitWindows', 'applyViewPreset', 'setDensity', 'openCommand', 'createDraft'
]);

export function validateWorkspaceIntent(
  intent: WorkspaceIntentProposal,
  ctx: WorkspaceIntentContext
): WorkspaceIntentDecision {
  const riskLevel: 'low-ui' | 'high-domain' = intent.kind === 'createDraft' ? 'high-domain' : 'low-ui';

  if (!ALLOWED_INTENT_KINDS.has(intent.kind)) {
    return { allowed: false, requiresPreviewRefresh: false, requiresConfirmation: false, riskLevel, reason: 'Desteklenmeyen çalışma alanı komutu.' };
  }
  if (detectPromptInjection(intent.reason) || detectPromptInjection(intent.previewSummary)) {
    return { allowed: false, requiresPreviewRefresh: false, requiresConfirmation: false, riskLevel, reason: 'Güvenilmez metin veya prompt injection deseni tespit edildi.' };
  }
  if (intent.businessScopeId !== ctx.activeBusinessScopeId) {
    return { allowed: false, requiresPreviewRefresh: false, requiresConfirmation: false, riskLevel, reason: 'İşletme kapsamı uyuşmuyor.' };
  }
  if (intent.expiresAtMs <= ctx.nowMs) {
    return { allowed: false, requiresPreviewRefresh: true, requiresConfirmation: false, riskLevel, reason: 'AI önerisinin süresi dolmuş; önizleme yenilenmelidir.' };
  }
  if (intent.expectedStateVersion !== ctx.currentStateVersion) {
    return { allowed: false, requiresPreviewRefresh: true, requiresConfirmation: false, riskLevel, reason: 'Çalışma alanı sürümü değişmiş; kör uygulama engellendi, önizleme yenileyin.' };
  }
  if (intent.appIds && intent.appIds.length > 0) {
    for (const appId of intent.appIds) {
      if (!VALID_APP_IDS.has(appId)) {
        return { allowed: false, requiresPreviewRefresh: false, requiresConfirmation: false, riskLevel, reason: `Bilinmeyen uygulama kimliği: ${appId}` };
      }
      const app = APP_BY_ID.get(appId)!;
      if (!evaluateAccess(ctx.access, app.permission.requiredAction).allowed) {
        return { allowed: false, requiresPreviewRefresh: false, requiresConfirmation: false, riskLevel, reason: `${app.label} için aktif yetki yok.` };
      }
    }
  }
  if (intent.kind === 'splitWindows' && (!intent.appIds || intent.appIds.length !== 2)) {
    return { allowed: false, requiresPreviewRefresh: false, requiresConfirmation: false, riskLevel, reason: 'Bölünmüş görünüm tam olarak 2 geçerli uygulama gerektirir.' };
  }
  if (intent.kind === 'createDraft' && !ctx.isOnline) {
    return { allowed: false, requiresPreviewRefresh: false, requiresConfirmation: false, riskLevel, reason: 'Sunucu otoritesi gerektiren iş taslakları çevrimdışı modda engellenir.' };
  }
  const requiresConfirmation = intent.kind === 'createDraft' || intent.kind === 'applyViewPreset' || intent.kind === 'setDensity';
  if (requiresConfirmation && !ctx.userConfirmed) {
    return { allowed: false, requiresPreviewRefresh: false, requiresConfirmation: true, riskLevel, reason: 'Kalıcı veya etkili değişiklik öncesi kullanıcı onayı gereklidir.' };
  }
  return { allowed: true, requiresPreviewRefresh: false, requiresConfirmation: false, riskLevel };
}

export interface WorkspaceUndoRecord {
  readonly intentId: string;
  readonly previousStateVersion: number;
  readonly previousAppIds: readonly string[];
  readonly previousDensity: 'standard' | 'compact';
  readonly appliedAtMs: number;
}

export function createIntentUndoRecord(
  intentId: string,
  previousStateVersion: number,
  previousAppIds: readonly string[],
  previousDensity: 'standard' | 'compact',
  nowMs: number
): WorkspaceUndoRecord {
  return { intentId, previousStateVersion, previousAppIds: [...previousAppIds], previousDensity, appliedAtMs: nowMs };
}
