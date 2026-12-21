export const DOMAIN_ERROR_CODES = [
  'INSUFFICIENT_STOCK',
  'ALREADY_REVERSED',
  'VALIDATION_ERROR',
  'VERSION_CONFLICT',
  'IDEMPOTENCY_CONFLICT',
  'UNSUPPORTED_CURRENCY',
  'SCOPE_VIOLATION',
  'TRANSACTION_LIMIT_EXCEEDED',
  'NOT_FOUND',
  'UNAUTHORIZED'
] as const;

export type DomainErrorCode = (typeof DOMAIN_ERROR_CODES)[number];

export const DEFAULT_DOMAIN_ERROR_MESSAGES: Readonly<Record<DomainErrorCode, string>> = {
  INSUFFICIENT_STOCK: 'Yetersiz kullanılabilir stok nedeniyle işlem reddedildi.',
  ALREADY_REVERSED: 'Bu fiş daha önce ters kayıt ile iptal edilmiş.',
  VALIDATION_ERROR: 'İşlem girdisi doğrulama kurallarını sağlamıyor.',
  VERSION_CONFLICT: 'Kayıt eşzamanlı olarak değişti; lütfen veriyi yenileyip tekrar deneyin.',
  IDEMPOTENCY_CONFLICT: 'Aynı istek anahtarı farklı bir işlem içeriğiyle tekrar kullanılamaz.',
  UNSUPPORTED_CURRENCY: 'Desteklenmeyen para birimi. İzin verilenler: TRY (₺), USD ($), EUR (€).',
  SCOPE_VIOLATION: 'Korumalı veya farklı envanter kapsamındaki kayıt değiştirilemez.',
  TRANSACTION_LIMIT_EXCEEDED: 'Fiş boyutu tek atomik işlem yazma sınırını aşıyor.',
  NOT_FOUND: 'İstenen kayıt bulunamadı.',
  UNAUTHORIZED: 'Bu işlem için doğrulanmış aktör veya yetki bulunamadı.'
};

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly userMessage: string;
  readonly details?: Readonly<Record<string, unknown>>;
  readonly correlationId?: string;

  constructor(
    code: DomainErrorCode,
    userMessage?: string,
    details?: Readonly<Record<string, unknown>>,
    correlationId?: string
  ) {
    const resolvedMessage = (userMessage ?? '').trim() || DEFAULT_DOMAIN_ERROR_MESSAGES[code];
    super(resolvedMessage);
    this.name = 'DomainError';
    this.code = code;
    this.userMessage = resolvedMessage;
    this.details = details;
    this.correlationId = correlationId;
  }
}

export function createDomainError(
  code: DomainErrorCode,
  userMessage?: string,
  details?: Readonly<Record<string, unknown>>,
  correlationId?: string
): DomainError {
  return new DomainError(code, userMessage, details, correlationId);
}

export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError;
}

export function isDomainErrorCode(value: unknown): value is DomainErrorCode {
  return typeof value === 'string' && (DOMAIN_ERROR_CODES as readonly string[]).includes(value);
}

export function toDomainError(
  error: unknown,
  fallbackCode: DomainErrorCode = 'VALIDATION_ERROR',
  fallbackMessage?: string
): DomainError {
  if (error instanceof DomainError) {
    return error;
  }
  if (error && typeof error === 'object' && 'code' in error) {
    const rawCode = (error as { code?: unknown }).code;
    if (isDomainErrorCode(rawCode)) {
      const msg = error instanceof Error ? error.message : fallbackMessage;
      return new DomainError(rawCode, msg);
    }
  }
  const msg = error instanceof Error ? error.message : fallbackMessage;
  return new DomainError(fallbackCode, msg);
}
