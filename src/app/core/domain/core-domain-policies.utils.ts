/**
 * Cross-cutting core domain policies:
 *   - Spec 03 §4: Turkish-aware product normalization preserving technical dimensions.
 *   - Spec 08 §5: Subcontracting (Fason) loss-tolerance guard blocking silent close.
 *   - Spec 09 §5: Planning automation tier guard (no Tier 3 for money/stock/approvals).
 */

export function normalizeTurkishProductText(raw: string): string {
  return raw
    .normalize('NFC')
    .toLocaleLowerCase('tr-TR')
    .replace(/(\d+)\s*[-–]?\s*(mm|cm|m|kg|gr|g|lt|ml|adet|ad)\b/gi, '$1$2')
    .replace(/[.,;:!?()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface FasonVarianceInput {
  readonly inputQty: number;
  readonly expectedOutputQty: number;
  readonly actualOutputQty: number;
  readonly scrapQty?: number;
  readonly lossTolerancePct?: number;
}

export interface FasonVarianceResult {
  readonly unexplainedLoss: number;
  readonly lossPct: number;
  readonly tolerancePct: number;
  readonly withinTolerance: boolean;
  readonly canCloseSilently: boolean;
  readonly reason?: string;
}

export function evaluateFasonVariance(input: FasonVarianceInput): FasonVarianceResult {
  const base = Math.max(0, Number(input.expectedOutputQty || input.inputQty || 0));
  const actual = Math.max(0, Number(input.actualOutputQty || 0));
  const scrap = Math.max(0, Number(input.scrapQty || 0));
  const tol = Math.max(0, Number(input.lossTolerancePct ?? 2));
  const unexplainedLoss = Math.max(0, Number((base - actual - scrap).toFixed(4)));
  const lossPct = base > 0 ? Number(((unexplainedLoss / base) * 100).toFixed(2)) : 0;
  const withinTolerance = lossPct <= tol;
  return {
    unexplainedLoss,
    lossPct,
    tolerancePct: tol,
    withinTolerance,
    canCloseSilently: withinTolerance,
    reason: withinTolerance
      ? undefined
      : `Fason fire/kayıp toleransı aşıldı: %${lossPct} > %${tol} (açıklanamayan kayıp: ${unexplainedLoss}). Yönetici onayı gerekli.`
  };
}

export type AutomationTier = 0 | 1 | 2 | 3;
export type SensitiveAutomationAction =
  | 'STOCK_ADJUSTMENT'
  | 'PAYMENT_POSTING'
  | 'SUPPLIER_APPROVAL'
  | 'FINANCIAL_CHANGE'
  | 'LOW_STOCK_ALERT'
  | 'DRAFT_REORDER_SUGGESTION';

const TIER3_FORBIDDEN: ReadonlySet<SensitiveAutomationAction> = new Set([
  'STOCK_ADJUSTMENT',
  'PAYMENT_POSTING',
  'SUPPLIER_APPROVAL',
  'FINANCIAL_CHANGE'
]);

export function isAutomationTierAllowed(
  tier: AutomationTier,
  action: SensitiveAutomationAction
): { readonly allowed: boolean; readonly reason?: string } {
  if (tier === 3 && TIER3_FORBIDDEN.has(action)) {
    return {
      allowed: false,
      reason: `Tier 3 otonom yürütme '${action}' işlemi için yasaktır; insan onayı zorunludur (Spec 09 §5).`
    };
  }
  return { allowed: true };
}
