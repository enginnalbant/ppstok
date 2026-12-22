export interface ExternalNavigationDecision {
  readonly allowed: boolean;
  readonly requiresConfirmation: boolean;
  readonly rel: 'noopener noreferrer';
  readonly target: '_blank';
  readonly reason?: string;
}

const TRUSTED_EXTERNAL_HOSTS = new Set<string>(['ppstok.app', 'docs.ppstok.app']);
const FORBIDDEN_URL_SCHEMES = /^(javascript|data|vbscript|file):/i;

export function evaluateExternalNavigation(rawUrl: string): ExternalNavigationDecision {
  const trimmed = rawUrl.trim();
  if (!trimmed || FORBIDDEN_URL_SCHEMES.test(trimmed)) {
    return {
      allowed: false,
      requiresConfirmation: false,
      rel: 'noopener noreferrer',
      target: '_blank',
      reason: 'Güvenli olmayan URL şeması engellendi.'
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        allowed: false,
        requiresConfirmation: false,
        rel: 'noopener noreferrer',
        target: '_blank',
        reason: `Desteklenmeyen protokol: ${parsed.protocol}`
      };
    }
    const isTrusted = TRUSTED_EXTERNAL_HOSTS.has(parsed.hostname.toLowerCase());
    return {
      allowed: true,
      requiresConfirmation: !isTrusted,
      rel: 'noopener noreferrer',
      target: '_blank',
      reason: isTrusted ? undefined : `Harici hedef (${parsed.hostname}) açılmadan önce kullanıcı onayı gerektirir.`
    };
  } catch {
    return {
      allowed: false,
      requiresConfirmation: false,
      rel: 'noopener noreferrer',
      target: '_blank',
      reason: 'Geçersiz URL biçimi.'
    };
  }
}

const FORBIDDEN_STORAGE_KEYS = new Set<string>([
  'token',
  'accessToken',
  'refreshToken',
  'idToken',
  'authorization',
  'documentText',
  'rawPrompt',
  'businessPayload',
  'customerList',
  'stockRecords',
  'financialRecords'
]);

export function sanitizeWorkspaceStoragePayload(
  payload: Readonly<Record<string, unknown>>
): { sanitized: Record<string, unknown>; strippedKeys: readonly string[] } {
  const sanitized: Record<string, unknown> = {};
  const strippedKeys: string[] = [];
  for (const [key, value] of Object.entries(payload)) {
    if (FORBIDDEN_STORAGE_KEYS.has(key)) {
      strippedKeys.push(key);
      continue;
    }
    sanitized[key] = value;
  }
  return { sanitized, strippedKeys };
}

export interface SessionBoundaryCleanupPlan {
  readonly closeAllScopeWindows: boolean;
  readonly clearInMemoryDomainCache: boolean;
  readonly storageKeyPrefixesToClear: readonly string[];
  readonly resetToSafeRoute: boolean;
}

export function planAccountOrScopeSwitchCleanup(
  reason: 'logout' | 'account-switch' | 'scope-switch',
  previousUserId: string
): SessionBoundaryCleanupPlan {
  if (reason === 'scope-switch') {
    return {
      closeAllScopeWindows: true,
      clearInMemoryDomainCache: true,
      storageKeyPrefixesToClear: [],
      resetToSafeRoute: false
    };
  }
  return {
    closeAllScopeWindows: true,
    clearInMemoryDomainCache: true,
    storageKeyPrefixesToClear: [
      `ppstok.workspace.v1.${previousUserId}`,
      `ppstok.personalization.v1.${previousUserId}`,
      `ppstok.appearance.v1.${previousUserId}`
    ],
    resetToSafeRoute: true
  };
}

export function formatNonEnumeratingPermissionDenied(): string {
  return 'Bu işlem veya kayıt için yetkiniz bulunmamaktadır.';
}

export function redactTelemetryFields(
  fields: Readonly<Record<string, unknown>>
): Record<string, unknown> {
  const redacted: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (/token|secret|password|email|phone|iban|tax|prompt|content/i.test(key)) {
      redacted[key] = '[REDACTED]';
    } else {
      redacted[key] = value;
    }
  }
  return redacted;
}
