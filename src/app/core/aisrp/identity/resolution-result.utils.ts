import type {
  MatchStage, ProductIdentifierRecord, ProductResolutionResult,
  ResolutionCandidate, ResolutionEvidence, ResolutionStatus
} from '../../../models';
import type { AisrpIndexFabric } from '../indexing/multi-layer-index.utils';

export function buildResolutionResult(
  eventId: string, status: ResolutionStatus, confidence: number, startedAt: number,
  opts: {
    candidate?: ResolutionCandidate;
    competingCandidates?: ResolutionCandidate[];
    evidences?: ResolutionEvidence[];
    aiUsed: boolean;
    indexPath: ProductResolutionResult['indexPath'];
    explanation: string;
  }
): ProductResolutionResult {
  const candidate = opts.candidate;
  return {
    eventId, status, confidence: Number(confidence.toFixed(4)),
    matchedProductId: candidate?.productId, matchedProductCode: candidate?.productCode,
    matchedProductName: candidate?.productName, matchStage: candidate?.matchStage, candidate,
    competingCandidates: opts.competingCandidates ?? [], evidences: opts.evidences ?? [],
    aiUsed: opts.aiUsed, indexPath: opts.indexPath,
    latencyMs: Math.max(0, Number((performance.now() - startedAt).toFixed(3))),
    explanation: opts.explanation
  };
}

export function resolveExactRecords(
  eventId: string, fabric: AisrpIndexFabric, records: ProductIdentifierRecord[], stage: MatchStage,
  confidence: number, indexPath: ProductResolutionResult['indexPath'], startedAt: number, verifiedHit: boolean
): ProductResolutionResult | null {
  const byProduct = new Map<string, ProductIdentifierRecord>();
  for (const record of records) if (!byProduct.has(record.productId)) byProduct.set(record.productId, record);
  const candidates: ResolutionCandidate[] = [];
  for (const [productId, record] of byProduct) {
    const meta = fabric.productsById.get(productId);
    if (!meta) continue;
    const evidence: ResolutionEvidence = {
      stage, label: `${record.scheme} Match`, detail: record.canonicalValue,
      score: confidence, verified: record.verificationStatus === 'verified'
    };
    candidates.push({
      productId, productCode: meta.product.productCode, productName: meta.product.productName,
      category: meta.product.category, unit: meta.product.unit, score: confidence,
      matchStage: stage, evidences: [evidence]
    });
  }
  if (candidates.length === 0) return null;
  if (candidates.length > 1) {
    return buildResolutionResult(eventId, 'ambiguous_match', 0.65, startedAt, {
      competingCandidates: candidates, evidences: candidates.flatMap(candidate => candidate.evidences),
      aiUsed: false, indexPath,
      explanation: `Multiple products matched (${candidates.map(candidate => candidate.productCode).join(', ')}); confirmation required.`
    });
  }
  const winner = candidates[0];
  return buildResolutionResult(eventId, verifiedHit ? 'exact_match' : 'probable_match', confidence, startedAt, {
    candidate: winner, evidences: winner.evidences, aiUsed: false, indexPath,
    explanation: `${verifiedHit ? 'Verified exact' : 'Unverified alias'} match via ${stage}: ${winner.productCode}.`
  });
}
