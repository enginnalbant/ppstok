/**
 * Product Intelligence alias & graph edge promotion guards (Intelligence Spec 07 §4 & §7).
 */

export type AliasState = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'REVOKED';
export type PiEdgeRelation = 'BELONGS_TO' | 'SIMILAR_TO' | 'SUBSTITUTE_FOR' | 'SUPPLIED_BY';

export interface EdgePromotionCheck {
  readonly allowed: boolean;
  readonly reason?: string;
}

export function canPromoteEdgeRelation(
  fromRelation: PiEdgeRelation,
  toRelation: PiEdgeRelation,
  opts: { readonly humanApproved: boolean; readonly hasEvidence?: boolean }
): EdgePromotionCheck {
  if (fromRelation === 'SIMILAR_TO' && toRelation === 'SUBSTITUTE_FOR') {
    if (!opts.humanApproved || !opts.hasEvidence) {
      return {
        allowed: false,
        reason: 'SIMILAR_TO ilişkisi kanıt ve insan onayı olmadan SUBSTITUTE_FOR olarak yükseltilemez (Spec 07 §7).'
      };
    }
  }
  return { allowed: true };
}

export function canPromoteAliasToExactIndex(
  state: AliasState,
  opts: { readonly hasCollision: boolean; readonly regressionPassed: boolean; readonly humanApproved: boolean }
): EdgePromotionCheck {
  if (state !== 'VERIFIED') {
    return { allowed: false, reason: `Yalnızca VERIFIED alias exact index'e alınabilir (mevcut: ${state}).` };
  }
  if (opts.hasCollision) {
    return { allowed: false, reason: 'Mevcut tanımlayıcılarla çakışma tespit edildi; önce belirsizliği çözün.' };
  }
  if (!opts.regressionPassed) {
    return { allowed: false, reason: 'Regresyon doğrulama seti geçilmeden alias yükseltilemez.' };
  }
  if (!opts.humanApproved) {
    return { allowed: false, reason: 'İnsan onayı olmadan alias üretim indeksine alınamaz.' };
  }
  return { allowed: true };
}
