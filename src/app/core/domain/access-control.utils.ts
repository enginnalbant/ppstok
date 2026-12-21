import { createDomainError } from './domain-errors.utils';

export type RuntimeEnvironment = 'demo' | 'preview' | 'staging' | 'production';

export type AppRole =
  | 'owner'
  | 'admin'
  | 'warehouse_operator'
  | 'purchasing'
  | 'finance'
  | 'viewer'
  | 'ai_service'
  | 'event_worker';

export type AppPermissionAction =
  | 'read'
  | 'write_stock'
  | 'approve_order'
  | 'reverse_receipt'
  | 'manage_roles'
  | 'export_data'
  | 'write_outbox_status';

export interface AccessContext {
  readonly uid: string | null;
  readonly email?: string | null;
  readonly emailVerified: boolean;
  readonly isAnonymous?: boolean;
  readonly environment: RuntimeEnvironment;
  readonly role: AppRole | null;
  readonly active: boolean;
  readonly businessScopeId: string;
  readonly targetBusinessScopeId: string;
}

export interface AccessDecision {
  readonly allowed: boolean;
  readonly reason?: string;
}

export const ROLE_PERMISSION_MATRIX: Readonly<Record<AppRole, readonly AppPermissionAction[]>> = {
  owner: ['read', 'write_stock', 'approve_order', 'reverse_receipt', 'manage_roles', 'export_data'],
  admin: ['read', 'write_stock', 'approve_order', 'reverse_receipt', 'manage_roles', 'export_data'],
  warehouse_operator: ['read', 'write_stock'],
  purchasing: ['read', 'approve_order', 'export_data'],
  finance: ['read', 'reverse_receipt', 'export_data'],
  viewer: ['read'],
  ai_service: ['read'],
  event_worker: ['read', 'write_outbox_status']
};

const SENSITIVE_AUDIT_KEYS = new Set([
  'password', 'token', 'idtoken', 'accesstoken', 'refreshtoken', 'secret', 'apikey',
  'authorization', 'cookie', 'photourl', 'image', 'phone', 'address', 'taxno',
  'rawocr', 'ocrimage', 'base64', 'privatekey'
]);

export function resolveRuntimeEnvironment(
  hostname?: string | null,
  explicitOverride?: string | null
): RuntimeEnvironment {
  const override = (explicitOverride ?? '').trim().toLowerCase();
  if (override === 'demo' || override === 'preview' || override === 'staging' || override === 'production') {
    return override;
  }
  const host = (hostname ?? '').trim().toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local')) {
    return 'demo';
  }
  if (host.startsWith('ais-dev-') || host.startsWith('ais-pre-') || host.endsWith('.vercel.app') || host.startsWith('preview.')) {
    return 'preview';
  }
  if (host.startsWith('staging.') || host.startsWith('stg.') || host.includes('-staging.')) {
    return 'staging';
  }
  return 'production';
}

export function shouldRequireLogin(env: RuntimeEnvironment): boolean {
  return env === 'production' || env === 'staging';
}

export function evaluateAccess(ctx: AccessContext, action: AppPermissionAction): AccessDecision {
  const isStrictEnv = shouldRequireLogin(ctx.environment);
  if (ctx.isAnonymous && isStrictEnv) {
    return { allowed: false, reason: 'Anonim oturumlar üretim/staging ortamında engellenmiştir.' };
  }
  if (!ctx.uid) {
    return { allowed: false, reason: 'Kimliği doğrulanmış kullanıcı oturumu gereklidir.' };
  }
  if (isStrictEnv && !ctx.emailVerified && ctx.role !== 'event_worker' && ctx.role !== 'ai_service') {
    return { allowed: false, reason: 'E-posta doğrulaması tamamlanmamış hesap erişemez.' };
  }
  if (!ctx.active || !ctx.role) {
    return { allowed: false, reason: 'Aktif işletme üyeliği bulunamadı veya iptal edildi.' };
  }
  if (!ctx.businessScopeId || ctx.businessScopeId !== ctx.targetBusinessScopeId) {
    return { allowed: false, reason: 'Farklı işletme kapsamındaki kayda erişim yasaktır.' };
  }
  const allowedActions = ROLE_PERMISSION_MATRIX[ctx.role] ?? [];
  if (!allowedActions.includes(action)) {
    return { allowed: false, reason: `Rol (${ctx.role}) bu işlem (${action}) için yetkili değil.` };
  }
  return { allowed: true };
}

export function assertAccess(ctx: AccessContext, action: AppPermissionAction): void {
  const decision = evaluateAccess(ctx, action);
  if (!decision.allowed) {
    throw createDomainError('UNAUTHORIZED', decision.reason, {
      action, role: ctx.role, environment: ctx.environment
    });
  }
}

export function deriveVerifiedActor(params: {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean;
  isAnonymous?: boolean;
  environment: RuntimeEnvironment;
}): string {
  if (params.uid && !params.isAnonymous) {
    if (shouldRequireLogin(params.environment) && !params.emailVerified) {
      throw createDomainError('UNAUTHORIZED', 'Doğrulanmamış oturumla kritik yazma yapılamaz.');
    }
    return (params.email ?? '').trim() || params.uid;
  }
  if (!shouldRequireLogin(params.environment)) {
    return `local-demo:${params.environment}`;
  }
  throw createDomainError('UNAUTHORIZED', 'Üretim/staging ortamında doğrulanmış oturum olmadan yazma yapılamaz.');
}

export function sanitizeAuditPayload(raw: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (SENSITIVE_AUDIT_KEYS.has(key.toLowerCase())) continue;
    if (typeof value === 'string' && value.length > 300) {
      clean[key] = `${value.slice(0, 297)}...`;
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      clean[key] = sanitizeAuditPayload(value as Record<string, unknown>);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}
