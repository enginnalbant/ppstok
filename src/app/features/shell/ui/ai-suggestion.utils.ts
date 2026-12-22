export type AiSuggestionKind =
  | 'navigation'
  | 'search'
  | 'filter'
  | 'summary'
  | 'workflow-draft'
  | 'anomaly'
  | 'action-proposal';

export type AiExecutionStatus = 'proposed' | 'authorized' | 'executed' | 'failed' | 'explained' | 'denied';

export interface AiSourceCitation {
  readonly sourceId: string;
  readonly label: string;
  readonly businessScopeId: string;
  readonly freshnessMinutes: number;
}

export interface AiActionProposal {
  readonly toolId: string;
  readonly parameters: Readonly<Record<string, unknown>>;
  readonly businessScopeId: string;
  readonly idempotencyKey: string;
  readonly approvalRequired: boolean;
  readonly status: AiExecutionStatus;
}

export interface AiSuggestionCardModel {
  readonly id: string;
  readonly kind: AiSuggestionKind;
  readonly title: string;
  readonly summaryText: string;
  readonly confidenceLabel: 'yüksek' | 'orta' | 'düşük';
  readonly citations: readonly AiSourceCitation[];
  readonly proposal?: AiActionProposal;
  readonly dismissed: boolean;
}

export interface AiProposalValidationResult {
  readonly allowed: boolean;
  readonly status: AiExecutionStatus;
  readonly reason?: string;
}

const INJECTION_RE = /<\s*script|javascript:|onerror\s*=|onload\s*=|ignore\s+previous\s+instructions/i;

export function sanitizeUntrustedAiText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function detectPromptInjection(raw: string): boolean {
  return INJECTION_RE.test(raw);
}

export function validateAiSuggestionExecution(
  card: AiSuggestionCardModel,
  ctx: { activeBusinessScopeId: string; isOnline: boolean; userConfirmed: boolean; maxStaleMinutes?: number }
): AiProposalValidationResult {
  const maxStale = ctx.maxStaleMinutes ?? 60;
  if (detectPromptInjection(card.summaryText) || detectPromptInjection(card.title)) {
    return { allowed: false, status: 'denied', reason: 'Güvenilmez metin veya prompt injection deseni tespit edildi.' };
  }
  if (card.citations.length === 0) {
    return { allowed: false, status: 'denied', reason: 'Kanıt/kaynak atfı eksik; doğrulanmamış öneri yürütülemez.' };
  }
  if (card.citations.some(c => c.businessScopeId !== ctx.activeBusinessScopeId)) {
    return { allowed: false, status: 'denied', reason: 'Farklı işletme kapsamına ait kanıt tespit edildi.' };
  }
  if (card.citations.some(c => c.freshnessMinutes > maxStale)) {
    return { allowed: false, status: 'failed', reason: 'Kaynak verisi bayat; önce güncel veri yenilenmelidir.' };
  }
  if (card.proposal) {
    if (!ctx.isOnline) {
      return { allowed: false, status: 'denied', reason: 'Sunucu otoritesi gerektiren AI aksiyonları çevrimdışı modda kapalıdır.' };
    }
    if (card.proposal.businessScopeId !== ctx.activeBusinessScopeId) {
      return { allowed: false, status: 'denied', reason: 'Aksiyon kapsamı aktif işletme kapsamıyla uyuşmuyor.' };
    }
    if (card.proposal.approvalRequired && !ctx.userConfirmed) {
      return { allowed: false, status: 'proposed', reason: 'Yüksek etkili işlem için açık kullanıcı onayı gereklidir.' };
    }
    return { allowed: true, status: 'authorized' };
  }
  return { allowed: true, status: 'explained' };
}
