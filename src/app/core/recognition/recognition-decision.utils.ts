import type {
  MatchRiskLevel,
  RecognitionCandidate,
  RecognitionDecisionCode,
  RecognitionLifecycleState,
  RecognitionOperationContext,
  StokKarti,
  UnifiedRecognitionResult
} from '../../models';
import { evaluateNearDuplicateRisk, maxRiskLevel } from './dangerous-similarity.utils';
import { computeCodeDiffSegments } from './weighted-ocr-distance.utils';

export interface DecisionEvaluationInput {
  observationId: string;
  candidates: RecognitionCandidate[];
  archivedMatch: StokKarti | null;
  exactBarcodePartIds: string[];
  exactCodePartIds: string[];
  barcodeInvalidReason: string | null;
  detectedBarcode: string;
  detectedProductCode: string;
  detectedName: string;
  context: RecognitionOperationContext;
  startedAtMs: number;
}

function decorateDiffs(top: RecognitionCandidate[]): RecognitionCandidate[] {
  if (top.length < 2) return top;
  const first = top[0];
  const second = top[1];
  return top.map((c, idx) => ({
    ...c,
    diffAgainstPeer: computeCodeDiffSegments(c.part.productCode, idx === 0 ? second.part.productCode : first.part.productCode)
  }));
}

export function decideRecognitionOutcome(input: DecisionEvaluationInput): UnifiedRecognitionResult {
  const latencyMs = Math.max(0, Number((performance.now() - input.startedAtMs).toFixed(3)));
  const highThreshold = input.context.highConfidenceThreshold ?? 95;
  const mediumThreshold = input.context.mediumConfidenceThreshold ?? 75;
  const minMargin = input.context.minCandidateMargin ?? 8;
  const autoAcceptEnabled = input.context.autoAcceptEnabled ?? true;

  const base = {
    observationId: input.observationId,
    detectedBarcode: input.detectedBarcode,
    detectedProductCode: input.detectedProductCode,
    detectedName: input.detectedName,
    barcodeInvalidReason: input.barcodeInvalidReason,
    archivedMatch: input.archivedMatch,
    latencyMs
  };

  if (input.barcodeInvalidReason && input.candidates.length === 0) {
    return {
      ...base, state: 'ERROR', decision: 'INVALID_INPUT', autoAccepted: false, confidence: 0, candidateMargin: 0,
      riskLevel: 'high', riskReasons: [input.barcodeInvalidReason], winner: null, candidates: [],
      contextConflictMessage: null, explanation: `Geçersiz barkod: ${input.barcodeInvalidReason}`
    };
  }

  if (input.archivedMatch && input.candidates.length === 0) {
    return {
      ...base, state: 'ARCHIVED_MATCH', decision: 'ARCHIVED_MATCH', autoAccepted: false, confidence: 95, candidateMargin: 0,
      riskLevel: 'high', riskReasons: ['Arşivlenmiş ürün kartı eşleşti'], winner: null, candidates: [],
      contextConflictMessage: null,
      explanation: `Arşivlenmiş ürün tespit edildi: ${input.archivedMatch.productCode} — ${input.archivedMatch.productName}. Yeni kart açmayın.`
    };
  }

  const ranked = decorateDiffs(input.candidates.slice(0, 3));
  const [top1, top2] = ranked;
  if (!top1 || top1.confidence < mediumThreshold) {
    return {
      ...base, state: 'UNMATCHED', decision: 'LOW_CONFIDENCE_UNMATCHED', autoAccepted: false,
      confidence: top1?.confidence ?? 0, candidateMargin: top1 && top2 ? top1.confidence - top2.confidence : 0,
      riskLevel: top1?.riskLevel ?? 'medium', riskReasons: top1?.riskReasons ?? ['Yeterli eşleşme kanıtı yok'],
      winner: null, candidates: ranked, contextConflictMessage: null,
      explanation: top1 ? `Düşük güven (${top1.confidence}%): Manuel doğrulama veya arama gerekli.` : 'Stok kataloğunda güvenilir eşleşme bulunamadı.'
    };
  }

  const margin = top2 ? Number((top1.confidence - top2.confidence).toFixed(1)) : 100;
  let riskLevel: MatchRiskLevel = top1.riskLevel;
  const riskReasons = [...top1.riskReasons];

  // Hard Safety 1: Conflicting exact barcode vs exact product code
  const barcodeCodeConflict =
    input.exactBarcodePartIds.length > 0 &&
    input.exactCodePartIds.length > 0 &&
    !input.exactBarcodePartIds.some(id => input.exactCodePartIds.includes(id));
  if (barcodeCodeConflict) {
    riskLevel = 'critical';
    riskReasons.push('Barkod ile ürün kodu farklı stok kartlarını gösteriyor.');
  }

  // Hard Safety 2: Duplicate barcode assigned to multiple active products
  if (input.exactBarcodePartIds.length > 1) {
    riskLevel = 'critical';
    riskReasons.push('Aynı barkod birden fazla aktif stok kartına atanmış.');
  }

  // Hard Safety 3: Context scope conflict (exact item outside active PO/warehouse)
  let contextConflictMessage: string | null = null;
  if (top1.outOfContextScope) {
    riskLevel = maxRiskLevel(riskLevel, 'high');
    contextConflictMessage =
      input.context.operationType === 'goods_receiving'
        ? 'Bu ürün seçili satın alma siparişi kapsamında değil.'
        : input.context.operationType === 'stock_counting' || input.context.operationType === 'stock_transfer'
          ? 'Tespit edilen ürün seçili depo/raf kapsamı dışında.'
          : 'Tespit edilen ürün aktif işlem kapsamı dışında.';
    riskReasons.push(contextConflictMessage);
  }

  // Hard Safety 4: Dangerous near-duplicate against 2nd candidate
  if (top2 && top2.confidence >= mediumThreshold) {
    const near = evaluateNearDuplicateRisk(top1.part, top2.part);
    if (near.conflicts.length > 0) {
      riskLevel = maxRiskLevel(riskLevel, near.riskLevel);
      riskReasons.push(near.conflicts[0].message);
    }
    if (margin < minMargin) {
      riskLevel = maxRiskLevel(riskLevel, 'high');
      riskReasons.push(`İlk iki aday çok yakın (${top1.part.productCode}: ${top1.confidence}% vs ${top2.part.productCode}: ${top2.confidence}%).`);
    }
  }

  const hasVerifiedDeterministicSignal = top1.evidences.some(
    e => e.verified && (e.type === 'exact_barcode' || e.type === 'normalized_gtin' || e.type === 'exact_product_code' || e.type === 'exact_sku_mpn' || e.type === 'confirmed_alias')
  );
  if (!hasVerifiedDeterministicSignal) {
    riskLevel = maxRiskLevel(riskLevel, 'medium');
    riskReasons.push('Yalnızca bulanık/OCR benzerliği — kullanıcı onayı zorunlu.');
  }

  if (barcodeCodeConflict || input.exactBarcodePartIds.length > 1 || contextConflictMessage) {
    return {
      ...base, state: 'CONFLICT_DETECTED', decision: 'CONFLICT_DETECTED', autoAccepted: false,
      confidence: top1.confidence, candidateMargin: margin, riskLevel, riskReasons,
      winner: null, candidates: ranked, contextConflictMessage,
      explanation: riskReasons[riskReasons.length - 1] || top1.explanation
    };
  }

  const canAutoAccept =
    autoAcceptEnabled &&
    top1.confidence >= highThreshold &&
    margin >= minMargin &&
    riskLevel === 'low' &&
    hasVerifiedDeterministicSignal;

  if (canAutoAccept) {
    return {
      ...base, state: 'HIGH_CONFIDENCE', decision: 'AUTO_ACCEPT', autoAccepted: true,
      confidence: top1.confidence, candidateMargin: margin, riskLevel: 'low', riskReasons: [],
      winner: top1, candidates: ranked, contextConflictMessage: null, explanation: top1.explanation
    };
  }

  const decision: RecognitionDecisionCode =
    top1.confidence >= highThreshold ? 'CONFIDENCE_HIGH_BUT_MATCH_NOT_SAFE' : 'NEEDS_CONFIRMATION';
  const state: RecognitionLifecycleState = 'NEEDS_CONFIRMATION';
  return {
    ...base, state, decision, autoAccepted: false,
    confidence: top1.confidence, candidateMargin: margin, riskLevel, riskReasons,
    winner: null, candidates: ranked, contextConflictMessage: null,
    explanation: riskReasons.length > 0 ? `${top1.explanation} · ${riskReasons[0]}` : top1.explanation
  };
}
