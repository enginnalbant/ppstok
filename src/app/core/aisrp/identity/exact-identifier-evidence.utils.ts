import type { ProductIdentifierRecord, RecognitionEvent } from '../../../models';
import { queryExact, type AisrpIndexFabric } from '../indexing/multi-layer-index.utils';

export interface ExactIdentifierEvidence {
  readonly records: ProductIdentifierRecord[];
  readonly conflictingRecords: ProductIdentifierRecord[];
}

export function collectExactIdentifierEvidence(
  fabric: AisrpIndexFabric,
  probes: readonly string[]
): ExactIdentifierEvidence {
  const probeHits = probes.map(probe => queryExact(fabric, probe));
  const allHits = probeHits.flat();
  const sets = probeHits.map(records => new Set(
    records.filter(record => record.verificationStatus === 'verified').map(record => record.productId)
  )).filter(ids => ids.size > 0);
  let common: Set<string> | null = null;
  for (const ids of sets) {
    if (common === null) common = new Set<string>(ids);
    else {
      const shared = new Set<string>();
      for (const id of common) if (ids.has(id)) shared.add(id);
      common = shared;
    }
  }
  if (sets.length > 1 && common?.size === 0) return { records: allHits, conflictingRecords: allHits };
  return {
    records: common ? allHits.filter(record => common!.has(record.productId)) : allHits,
    conflictingRecords: []
  };
}

export function resolveExactIdentifierConsensus(
  event: RecognitionEvent,
  fabric: AisrpIndexFabric
): { records: ProductIdentifierRecord[]; conflicting: boolean } {
  const barcode = event.label?.barcodeData;
  const probes = [
    event.gs1?.gtin, event.qr?.stockCode, barcode?.canonicalValue,
    event.label?.stockCode, event.label?.productName, event.label?.barcodeValue,
    event.label?.mpn, event.normalizedValue, event.rawValue
  ].filter((value): value is string => Boolean(value?.trim()));
  const evidence = collectExactIdentifierEvidence(fabric, probes);
  return { records: evidence.records, conflicting: evidence.conflictingRecords.length > 0 };
}
