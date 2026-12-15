import type { ProductIdentifierRecord, RecognitionEvent } from '../../../models';
import { queryExact, type AisrpIndexFabric } from '../indexing/multi-layer-index.utils';

export interface ExactIdentifierConsensus {
  readonly records: ProductIdentifierRecord[];
  readonly conflicting: boolean;
}

/** Intersects only exact verified observations; disagreeing fields are kept ambiguous. */
export function resolveExactIdentifierConsensus(
  event: RecognitionEvent,
  fabric: AisrpIndexFabric
): ExactIdentifierConsensus {
  const lb = event.label?.barcodeData;
  const probes = Array.from(new Set([
    event.gs1?.gtin, event.qr?.stockCode, lb?.canonicalValue, event.label?.stockCode,
    event.label?.productName, event.label?.barcodeValue, event.label?.mpn, event.normalizedValue, event.rawValue
  ].filter((value): value is string => Boolean(value?.trim()))));
  const probeHits = probes.map(probe => queryExact(fabric, probe));
  const allRecords = probeHits.flat();
  const observedSets = probeHits
    .map(records => new Set<string>(records
      .filter(record => record.verificationStatus === 'verified')
      .map(record => record.productId)))
    .filter(ids => ids.size > 0);

  let commonIds: Set<string> | null = null;
  for (const ids of observedSets) {
    if (commonIds === null) commonIds = new Set<string>(ids);
    else {
      const intersection = new Set<string>();
      for (const id of commonIds) if (ids.has(id)) intersection.add(id);
      commonIds = intersection;
    }
  }
  const conflicting = observedSets.length > 1 && commonIds?.size === 0;
  return {
    records: commonIds && !conflicting ? allRecords.filter(record => commonIds!.has(record.productId)) : allRecords,
    conflicting
  };
}
