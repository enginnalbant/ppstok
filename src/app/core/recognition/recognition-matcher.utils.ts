import type {
  RecognitionEvidenceItem,
  RecognitionObservationInput,
  RecognitionOperationContext,
  StokKarti,
  UnifiedRecognitionResult
} from '../../models';
import { familyFor, profileOf } from '../aisrp/catalog-knowledge/code-intelligence/code-grammar.utils';
import { validateBarcode } from '../aisrp/recognition/barcode-validator.utils';
import { lookupExactBarcodeIds, type CatalogRecognitionIndex } from './catalog-recognition-index.utils';
import { decideRecognitionOutcome } from './recognition-decision.utils';
import { collectFuzzyAndNameEvidence, extractObservationCodes, scoreAndRankCandidates } from './recognition-scoring.utils';
import { compactCodePreservingChars, normalizeCodePreservingChars } from './weighted-ocr-distance.utils';

/**
 * Unified evidence-based, context-aware matching engine.
 * Combines independent evidence groups (barcode, code, alias, supplier ref, OCR weighted code, name tokens, context)
 * without first-match-wins blindness or destructive code normalization.
 */
export function matchRecognitionObservation(
  obs: RecognitionObservationInput,
  index: CatalogRecognitionIndex,
  context: RecognitionOperationContext = { operationType: 'general_search' },
  barcodePrefix = 'INV-'
): UnifiedRecognitionResult {
  const startedAtMs = performance.now();
  const obsId = obs.observationId || `obs_${Date.now()}`;
  const rawBarcode = (obs.barcodeValue || '').trim();
  const codes = extractObservationCodes(obs, barcodePrefix);
  const ocrCombined = `${obs.productCodeText || ''}\n${obs.ocrText || ''}`.trim();

  let barcodeInvalidReason: string | null = null;
  if (rawBarcode && (/^\d{8}$|^\d{12,14}$/.test(rawBarcode) || obs.barcodeFormat)) {
    const val = validateBarcode(rawBarcode, obs.barcodeFormat);
    if (!val.valid && /^\d{8}$|^\d{12,14}$/.test(rawBarcode)) {
      barcodeInvalidReason = val.reason || 'Barkod kontrol basamağı geçersiz';
    }
  }

  const evidenceByPart = new Map<string, RecognitionEvidenceItem[]>();
  const addEvidence = (partId: string, item: RecognitionEvidenceItem) => {
    const list = evidenceByPart.get(partId) ?? [];
    list.push(item);
    evidenceByPart.set(partId, list);
  };
  const archivedMatches: StokKarti[] = [];
  const exactBarcodeActiveIds: string[] = [];
  const exactCodeActiveIds: string[] = [];

  if (rawBarcode && !barcodeInvalidReason) {
    for (const id of lookupExactBarcodeIds(index, rawBarcode)) {
      const entry = index.byId.get(id);
      if (!entry) continue;
      if (entry.part.archived) { archivedMatches.push(entry.part); continue; }
      exactBarcodeActiveIds.push(id);
      const isGtin = Boolean(entry.gtin14 && /^\d{8,14}$/.test(rawBarcode));
      addEvidence(id, {
        type: isGtin ? 'normalized_gtin' : 'exact_barcode', group: 'barcode_decode',
        source: obs.barcodeSource ?? 'zxing', rawValue: rawBarcode, normalizedValue: entry.gtin14 || entry.normalizedBarcode,
        score: 98, verified: true, detail: isGtin ? `Doğrulanmış GTIN (${rawBarcode})` : `Tam barkod (${rawBarcode})`
      });
    }
  }

  for (const rawCode of codes) {
    const canon = normalizeCodePreservingChars(rawCode);
    const compact = compactCodePreservingChars(rawCode);
    for (const id of new Set([...(index.byCode.get(canon) ?? []), ...(index.byCompactCode.get(compact) ?? [])])) {
      const entry = index.byId.get(id);
      if (!entry) continue;
      if (entry.part.archived) { archivedMatches.push(entry.part); continue; }
      if (!exactCodeActiveIds.includes(id)) exactCodeActiveIds.push(id);
      const fam = familyFor(profileOf(canon));
      addEvidence(id, {
        type: 'exact_product_code', group: 'ocr_code', source: obs.productCodeText ? 'tesseract' : 'manual',
        rawValue: rawCode, normalizedValue: canon, score: 97, verified: true,
        detail: fam ? `Tam ürün kodu (${canon} · ${fam})` : `Tam ürün kodu (${canon})`
      });
    }
    for (const id of new Set([...(index.bySku.get(canon) ?? []), ...(index.byMpn.get(canon) ?? [])])) {
      const entry = index.byId.get(id);
      if (!entry || entry.part.archived) continue;
      addEvidence(id, {
        type: 'exact_sku_mpn', group: 'ocr_code', source: 'catalog',
        rawValue: rawCode, normalizedValue: canon, score: 95, verified: true, detail: `SKU/MPN eşleşmesi (${canon})`
      });
    }
    for (const al of index.byAlias.get(canon) ?? []) {
      const entry = index.byId.get(al.partId);
      if (!entry || entry.part.archived) continue;
      const trusted = al.trustLevel === 'repeatedly_validated' || al.trustLevel === 'trusted_catalog';
      addEvidence(al.partId, {
        type: 'confirmed_alias', group: 'catalog_alias', source: 'learning',
        rawValue: rawCode, normalizedValue: canon, score: trusted ? 96 : 90, verified: trusted,
        detail: `Onaylı alias (${al.rawValue}, ×${al.confirmCount})`
      });
    }
    const supKey = context.preferredSupplierId ? `${context.preferredSupplierId}::${canon}` : canon;
    for (const sp of [...(index.bySupplierRef.get(supKey) ?? []), ...(index.bySupplierRef.get(canon) ?? [])]) {
      const entry = index.byId.get(sp.partId);
      if (!entry || entry.part.archived) continue;
      const supplierMatches = Boolean(context.preferredSupplierId && sp.cariId === context.preferredSupplierId);
      addEvidence(sp.partId, {
        type: 'supplier_reference', group: 'supplier_ref', source: 'catalog',
        rawValue: rawCode, normalizedValue: canon, score: supplierMatches ? 94 : 86, verified: supplierMatches,
        detail: `Tedarikçi kodu (${sp.supplierSku})`
      });
    }
  }

  const unambiguousExact =
    (exactBarcodeActiveIds.length === 1 && exactCodeActiveIds.length === 0 && !ocrCombined) ||
    (exactCodeActiveIds.length === 1 && exactBarcodeActiveIds.length <= 1 && !obs.ocrText &&
      (exactBarcodeActiveIds.length === 0 || exactBarcodeActiveIds[0] === exactCodeActiveIds[0]));
  if (!unambiguousExact) {
    collectFuzzyAndNameEvidence(codes, ocrCombined, index, exactCodeActiveIds, addEvidence);
  }
  const candidates = scoreAndRankCandidates(evidenceByPart, index, obs, ocrCombined, context);
  return decideRecognitionOutcome({
    observationId: obsId, candidates, archivedMatch: archivedMatches[0] ?? null,
    exactBarcodePartIds: exactBarcodeActiveIds, exactCodePartIds: exactCodeActiveIds,
    barcodeInvalidReason, detectedBarcode: rawBarcode, detectedProductCode: codes[0] || '',
    detectedName: ocrCombined.split(/\r?\n/).find(l => l.trim().length >= 3 && !codes.includes(l.trim()))?.trim() || '',
    context, startedAtMs
  });
}
