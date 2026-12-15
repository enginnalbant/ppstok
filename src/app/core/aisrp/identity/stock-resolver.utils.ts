import type {
  AisrpFeedbackRecord, IdentifierScheme, MatchStage, ProductIdentifierRecord,
  ProductResolutionResult, RecognitionEvent, ResolutionCandidate, ResolutionEvidence, ResolutionStatus
} from '../../../models';
import { validateBarcodeCheckDigit } from './normalizer.utils';
import { queryExact, type AisrpIndexFabric } from '../indexing/multi-layer-index.utils';
import type { ProductKnowledgeGraph } from '../graph/knowledge-graph.utils';
import { universalSemanticStockSearch, type AiRerankProvider } from '../intelligence/ai-gateway.utils';

export interface StockResolutionContext {
  tenantId?: string;
  fabric: AisrpIndexFabric;
  graph?: ProductKnowledgeGraph;
  feedbackRecords?: readonly AisrpFeedbackRecord[];
  aiProvider?: AiRerankProvider;
  probableThreshold?: number;
  ambiguityMargin?: number;
}

const EXACT_SCHEMES = new Set<IdentifierScheme>(['EAN', 'UPC', 'GTIN', 'QR', 'PACKAGING', 'INTERNAL']);
const SKU_SCHEMES = new Set<IdentifierScheme>(['SKU', 'MPN']);
const ALIAS_SCHEMES = new Set<IdentifierScheme>(['ALIAS', 'HISTORICAL']);

function buildResult(
  eventId: string, status: ResolutionStatus, confidence: number, startedAt: number,
  opts: {
    candidate?: ResolutionCandidate; competingCandidates?: ResolutionCandidate[];
    evidences?: ResolutionEvidence[]; aiUsed: boolean;
    indexPath: ProductResolutionResult['indexPath']; explanation: string;
  }
): ProductResolutionResult {
  const c = opts.candidate;
  return {
    eventId, status, confidence: Number(confidence.toFixed(4)),
    matchedProductId: c?.productId, matchedProductCode: c?.productCode,
    matchedProductName: c?.productName, matchStage: c?.matchStage, candidate: c,
    competingCandidates: opts.competingCandidates ?? [], evidences: opts.evidences ?? [],
    aiUsed: opts.aiUsed, indexPath: opts.indexPath,
    latencyMs: Math.max(0, Number((performance.now() - startedAt).toFixed(3))),
    explanation: opts.explanation
  };
}

function resolveFromRecords(
  eventId: string, fabric: AisrpIndexFabric, records: ProductIdentifierRecord[], stage: MatchStage,
  confidence: number, indexPath: ProductResolutionResult['indexPath'], startedAt: number, verifiedHit: boolean
): ProductResolutionResult | null {
  const byProduct = new Map<string, ProductIdentifierRecord>();
  for (const r of records) if (!byProduct.has(r.productId)) byProduct.set(r.productId, r);
  const cands: ResolutionCandidate[] = [];
  for (const [productId, rec] of byProduct.entries()) {
    const meta = fabric.productsById.get(productId);
    if (!meta) continue;
    const ev: ResolutionEvidence = { stage, label: `${rec.scheme} Match`, detail: rec.canonicalValue, score: confidence, verified: rec.verificationStatus === 'verified' };
    cands.push({ productId, productCode: meta.product.productCode, productName: meta.product.productName, category: meta.product.category, unit: meta.product.unit, score: confidence, matchStage: stage, evidences: [ev] });
  }
  if (cands.length === 0) return null;
  if (cands.length > 1) {
    return buildResult(eventId, 'ambiguous_match', 0.65, startedAt, {
      competingCandidates: cands, evidences: cands.flatMap((c) => c.evidences),
      aiUsed: false, indexPath, explanation: `Multiple products matched (${cands.map((c) => c.productCode).join(', ')}); confirmation required.`
    });
  }
  const winner = cands[0];
  return buildResult(eventId, verifiedHit ? 'exact_match' : 'probable_match', confidence, startedAt, {
    candidate: winner, evidences: winner.evidences, aiUsed: false, indexPath,
    explanation: `${verifiedHit ? 'Verified exact' : 'Unverified alias'} match via ${stage}: ${winner.productCode}.`
  });
}

export function resolveStockIdentity(event: RecognitionEvent, ctx: StockResolutionContext): ProductResolutionResult {
  const startedAt = performance.now();
  const raw = event.rawValue?.trim() ?? '';
  if (!raw && !event.gs1?.gtin && !event.label?.rawText) {
    return buildResult(event.eventId, 'invalid_input', 0, startedAt, { aiUsed: false, indexPath: 'none', explanation: 'Empty recognition input.' });
  }

  // Stage 1: Invalid barcode checksum -> immediate invalid_input
  const lb = event.label?.barcodeData;
  if (lb && (!lb.valid || !lb.checkDigitValid)) {
    return buildResult(event.eventId, 'invalid_input', 0, startedAt, { aiUsed: false, indexPath: 'none', explanation: lb.reason ?? 'Invalid barcode check digit.' });
  }
  if (event.source === 'barcode' || event.source === 'hid' || event.format) {
    const check = validateBarcodeCheckDigit(event.gs1?.gtin ?? raw, event.format);
    if (!check.valid) {
      return buildResult(event.eventId, 'invalid_input', 0, startedAt, { aiUsed: false, indexPath: 'none', explanation: check.reason ?? 'Invalid barcode checksum.' });
    }
  }

  const probes = Array.from(new Set([
    event.gs1?.gtin, event.qr?.stockCode, lb?.canonicalValue, event.label?.stockCode,
    event.label?.productName, event.label?.barcodeValue, event.label?.mpn, event.normalizedValue, raw
  ].filter((v): v is string => Boolean(v?.trim()))));
  const probeHits = probes.map(probe => queryExact(ctx.fabric, probe));
  const exactHitsAll = probeHits.flat();
  const verifiedProbeHits = probeHits.map(records => records.filter(record => record.verificationStatus === 'verified'));
  const observedSets = verifiedProbeHits
    .map(records => new Set<string>(records.map(record => record.productId)))
    .filter((ids: Set<string>) => ids.size > 0);
  let commonIds: Set<string> | null = null;
  for (const ids of observedSets) {
    if (commonIds === null) commonIds = new Set<string>(ids);
    else {
      const intersection = new Set<string>();
      for (const id of commonIds) if (ids.has(id)) intersection.add(id);
      commonIds = intersection;
    }
  }
  if (observedSets.length > 1 && commonIds?.size === 0) {
    return resolveFromRecords(event.eventId, ctx.fabric, exactHitsAll, 'exact_identifier', 0.9, 'exact', startedAt, false)!;
  }
  const exactHits: ProductIdentifierRecord[] = commonIds
    ? exactHitsAll.filter(record => commonIds!.has(record.productId))
    : exactHitsAll;

  // Stage 2: Exact verified identifier -> immediate exact_match (AI NEVER overrides)
  const verifiedPrimary = exactHits.filter((r) => r.verificationStatus === 'verified' && EXACT_SCHEMES.has(r.scheme));
  if (verifiedPrimary.length > 0) {
    const res = resolveFromRecords(event.eventId, ctx.fabric, verifiedPrimary, 'exact_identifier', 1.0, 'exact', startedAt, true);
    if (res) return res;
  }

  // Stage 3: Exact SKU / MPN -> exact_match
  const verifiedSkuMpn = exactHits.filter((r) => r.verificationStatus === 'verified' && SKU_SCHEMES.has(r.scheme));
  if (verifiedSkuMpn.length > 0) {
    const res = resolveFromRecords(event.eventId, ctx.fabric, verifiedSkuMpn, 'exact_sku_mpn', 0.98, 'exact', startedAt, true);
    if (res) return res;
  }

  // Stage 4: Alias / historical code (+ OCR correction fallback for OCR/label)
  const aliasHits = exactHits.filter((r) => ALIAS_SCHEMES.has(r.scheme));
  if (aliasHits.length > 0) {
    const hasVerified = aliasHits.some((r) => r.verificationStatus === 'verified');
    const res = resolveFromRecords(event.eventId, ctx.fabric, aliasHits, 'alias_historical', hasVerified ? 0.94 : 0.78, hasVerified ? 'exact' : 'lexical', startedAt, hasVerified);
    if (res) {
      if (hasVerified || !['camera', 'barcode', 'qr', 'hid', 'ocr', 'label', 'image'].includes(event.source)) return res;
      return buildResult(event.eventId, 'ambiguous_match', res.confidence, startedAt, {
        competingCandidates: res.candidate ? [res.candidate] : res.competingCandidates,
        evidences: res.evidences, aiUsed: false, indexPath: 'lexical',
        explanation: 'Unverified alias candidate. Operator confirmation is required before selection.'
      });
    }
  }
  // Camera-origin identifiers must never fall through to fuzzy product selection.
  if (['camera', 'barcode', 'qr', 'hid'].includes(event.source) || (event.source === 'image' && Boolean(event.format))) return buildResult(event.eventId, 'unmatched', 0, startedAt, { aiUsed: false, indexPath: 'none', explanation: 'No exact verified stock code or barcode match; no product was selected.' });

  // Stages 5-8: Prefix/Token + Trigram Fuzzy + Semantic Vector + Graph + Bounded AI Reranker
  const queryText = [raw, event.label?.productName, event.label?.dimensions, event.label?.material, event.label?.surface].filter(Boolean).join(' ');
  const search = universalSemanticStockSearch(queryText, ctx.fabric, {
    tenantId: ctx.tenantId ?? ctx.fabric.tenantId, graph: ctx.graph, feedbackRecords: ctx.feedbackRecords, provider: ctx.aiProvider
  });
  const [top1, top2] = search.candidates;
  if (event.source === 'ocr' || event.source === 'label' || (event.source === 'image' && !event.format)) {
    if (!top1 || top1.score < 0.38) {
      return buildResult(event.eventId, 'unmatched', top1?.score ?? 0, startedAt, {
        competingCandidates: search.candidates.slice(0, 5), aiUsed: true, indexPath: 'hybrid_ai', explanation: search.summaryEn
      });
    }
    return buildResult(event.eventId, 'ambiguous_match', top1.score, startedAt, {
      competingCandidates: search.candidates.slice(0, 5), evidences: top1.evidences, aiUsed: true, indexPath: 'hybrid_ai',
      explanation: 'OCR candidates are suggestions only. Confirm the observed stock name before adding any item.'
    });
  }
  const probableThreshold = ctx.probableThreshold ?? 0.62;
  const ambiguityMargin = ctx.ambiguityMargin ?? 0.08;
  if (!top1 || top1.score < 0.38) {
    return buildResult(event.eventId, 'unmatched', top1?.score ?? 0, startedAt, {
      competingCandidates: search.candidates.slice(0, 5), evidences: top1?.evidences ?? [], aiUsed: true, indexPath: 'hybrid_ai', explanation: search.summaryEn
    });
  }
  const close = Boolean(top2 && top2.score >= 0.45 && top1.score - top2.score <= ambiguityMargin);
  if (close || top1.score < probableThreshold) {
    return buildResult(event.eventId, 'ambiguous_match', top1.score, startedAt, {
      candidate: top1, competingCandidates: search.candidates.slice(0, 5), evidences: top1.evidences,
      aiUsed: true, indexPath: 'hybrid_ai', explanation: `Ambiguous candidates (${top1.productCode} vs ${top2?.productCode ?? 'low confidence'}); confirmation required.`
    });
  }
  return buildResult(event.eventId, 'probable_match', top1.score, startedAt, {
    candidate: top1, competingCandidates: search.candidates.slice(1, 5), evidences: top1.evidences,
    aiUsed: true, indexPath: 'hybrid_ai', explanation: search.summaryEn
  });
}
