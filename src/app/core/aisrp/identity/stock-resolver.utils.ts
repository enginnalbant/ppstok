import type {
  AisrpFeedbackRecord, IdentifierScheme, ProductIdentifierRecord, ProductResolutionResult, RecognitionEvent
} from '../../../models';
import { validateBarcodeCheckDigit } from './normalizer.utils';
import type { AisrpIndexFabric } from '../indexing/multi-layer-index.utils';
import { collectExactIdentifierEvidence } from './exact-identifier-evidence.utils';
import { buildResolutionResult, resolveExactRecords } from './resolution-result.utils';
import type { ProductKnowledgeGraph } from '../graph/knowledge-graph.utils';
import { universalSemanticStockSearch, type AiRerankProvider } from '../intelligence/ai-gateway.utils';
import { validateBarcodeCheckDigit } from './normalizer.utils';
import type { AisrpIndexFabric } from '../indexing/multi-layer-index.utils';
import { resolveExactIdentifierConsensus } from './exact-identifier-evidence.utils';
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

export function resolveStockIdentity(event: RecognitionEvent, ctx: StockResolutionContext): ProductResolutionResult {
  const startedAt = performance.now();
  const raw = event.rawValue?.trim() ?? '';
  if (!raw && !event.gs1?.gtin && !event.label?.rawText) {
    return buildResolutionResult(event.eventId, 'invalid_input', 0, startedAt, { aiUsed: false, indexPath: 'none', explanation: 'Empty recognition input.' });
  }

  // Stage 1: Invalid barcode checksum -> immediate invalid_input
  const lb = event.label?.barcodeData;
  if (lb && (!lb.valid || !lb.checkDigitValid)) {
    return buildResolutionResult(event.eventId, 'invalid_input', 0, startedAt, { aiUsed: false, indexPath: 'none', explanation: lb.reason ?? 'Invalid barcode check digit.' });
  }
  if (event.source === 'barcode' || event.source === 'hid' || event.format) {
    const check = validateBarcodeCheckDigit(event.gs1?.gtin ?? raw, event.format);
    if (!check.valid) {
      return buildResolutionResult(event.eventId, 'invalid_input', 0, startedAt, { aiUsed: false, indexPath: 'none', explanation: check.reason ?? 'Invalid barcode checksum.' });
    }
  }

  const probes = Array.from(new Set([
    event.gs1?.gtin, event.qr?.stockCode, lb?.canonicalValue, event.label?.stockCode,
    event.label?.productName, event.label?.barcodeValue, event.label?.mpn, event.normalizedValue, raw
  ].filter((value): value is string => Boolean(value?.trim()))));
  const consensus = collectExactIdentifierEvidence(ctx.fabric, probes);
  if (consensus.conflictingRecords.length > 0) {
    return resolveExactRecords(event.eventId, ctx.fabric, consensus.conflictingRecords, 'exact_identifier', 0.9, 'exact', startedAt, false)!;
  }
  const exactHits = consensus.records;

  // Stage 2: Exact verified identifier -> immediate exact_match (AI NEVER overrides)
  const verifiedPrimary = exactHits.filter((r) => r.verificationStatus === 'verified' && EXACT_SCHEMES.has(r.scheme));
  if (verifiedPrimary.length > 0) {
    const res = resolveExactRecords(event.eventId, ctx.fabric, verifiedPrimary, 'exact_identifier', 1.0, 'exact', startedAt, true);
    if (res) return res;
  }

  // Stage 3: Exact SKU / MPN -> exact_match
  const verifiedSkuMpn = exactHits.filter((r) => r.verificationStatus === 'verified' && SKU_SCHEMES.has(r.scheme));
  if (verifiedSkuMpn.length > 0) {
    const res = resolveExactRecords(event.eventId, ctx.fabric, verifiedSkuMpn, 'exact_sku_mpn', 0.98, 'exact', startedAt, true);
    if (res) return res;
  }

  // Stage 4: Alias / historical code (+ OCR correction fallback for OCR/label)
  const aliasHits = exactHits.filter((r) => ALIAS_SCHEMES.has(r.scheme));
  if (aliasHits.length > 0) {
    const hasVerified = aliasHits.some((r) => r.verificationStatus === 'verified');
    const res = resolveExactRecords(event.eventId, ctx.fabric, aliasHits, 'alias_historical', hasVerified ? 0.94 : 0.78, hasVerified ? 'exact' : 'lexical', startedAt, hasVerified);
    if (res) {
      if (hasVerified || !['camera', 'barcode', 'qr', 'hid', 'ocr', 'label', 'image'].includes(event.source)) return res;
      return buildResolutionResult(event.eventId, 'ambiguous_match', res.confidence, startedAt, {
        competingCandidates: res.candidate ? [res.candidate] : res.competingCandidates,
        evidences: res.evidences, aiUsed: false, indexPath: 'lexical',
        explanation: 'Unverified alias candidate. Operator confirmation is required before selection.'
      });
    }
  }
  // Camera-origin identifiers must never fall through to fuzzy product selection.
  if (['camera', 'barcode', 'qr', 'hid'].includes(event.source) || (event.source === 'image' && Boolean(event.format))) return buildResolutionResult(event.eventId, 'unmatched', 0, startedAt, { aiUsed: false, indexPath: 'none', explanation: 'No exact verified stock code or barcode match; no product was selected.' });

  // Stages 5-8: Prefix/Token + Trigram Fuzzy + Semantic Vector + Graph + Bounded AI Reranker
  const queryText = [raw, event.label?.productName, event.label?.dimensions, event.label?.material, event.label?.surface].filter(Boolean).join(' ');
  const search = universalSemanticStockSearch(queryText, ctx.fabric, {
    tenantId: ctx.tenantId ?? ctx.fabric.tenantId, graph: ctx.graph, feedbackRecords: ctx.feedbackRecords, provider: ctx.aiProvider
  });
  const [top1, top2] = search.candidates;
  if (event.source === 'ocr' || event.source === 'label' || (event.source === 'image' && !event.format)) {
    if (!top1 || top1.score < 0.38) {
      return buildResolutionResult(event.eventId, 'unmatched', top1?.score ?? 0, startedAt, {
        competingCandidates: search.candidates.slice(0, 5), aiUsed: true, indexPath: 'hybrid_ai', explanation: search.summaryEn
      });
    }
    return buildResolutionResult(event.eventId, 'ambiguous_match', top1.score, startedAt, {
      competingCandidates: search.candidates.slice(0, 5), evidences: top1.evidences, aiUsed: true, indexPath: 'hybrid_ai',
      explanation: 'OCR candidates are suggestions only. Confirm the observed stock name before adding any item.'
    });
  }
  const probableThreshold = ctx.probableThreshold ?? 0.62;
  const ambiguityMargin = ctx.ambiguityMargin ?? 0.08;
  if (!top1 || top1.score < 0.38) {
    return buildResolutionResult(event.eventId, 'unmatched', top1?.score ?? 0, startedAt, {
      competingCandidates: search.candidates.slice(0, 5), evidences: top1?.evidences ?? [], aiUsed: true, indexPath: 'hybrid_ai', explanation: search.summaryEn
    });
  }
  const close = Boolean(top2 && top2.score >= 0.45 && top1.score - top2.score <= ambiguityMargin);
  if (close || top1.score < probableThreshold) {
    return buildResolutionResult(event.eventId, 'ambiguous_match', top1.score, startedAt, {
      candidate: top1, competingCandidates: search.candidates.slice(0, 5), evidences: top1.evidences,
      aiUsed: true, indexPath: 'hybrid_ai', explanation: `Ambiguous candidates (${top1.productCode} vs ${top2?.productCode ?? 'low confidence'}); confirmation required.`
    });
  }
  return buildResolutionResult(event.eventId, 'probable_match', top1.score, startedAt, {
    candidate: top1, competingCandidates: search.candidates.slice(1, 5), evidences: top1.evidences,
    aiUsed: true, indexPath: 'hybrid_ai', explanation: search.summaryEn
  });
}
