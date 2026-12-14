/** Phase 1: source-preserving catalog ingestion + data-quality report. */
export interface CatalogSourceRecord {
  readonly rowRef: number;
  readonly rawCode: string;
  readonly rawName: string;
  /** Unconfirmed business meaning: never mapped to stock quantity. */
  readonly rawNumericValue: number | null;
  readonly canonicalCode: string;
}

export interface CatalogQualityReport {
  total: number;
  uniqueCodes: number;
  uniqueNames: number;
  duplicateNameGroups: { name: string; codes: string[] }[];
  duplicateCanonicalCodes: string[];
  codesWithEdgeWhitespace: string[];
  nonZeroValues: number;
  negativeValues: number;
}

/** Lookup form only; the raw code is never modified. */
export function canonicalizeCode(raw: string): string {
  return raw.normalize('NFKC').replace(/[\s\-_.\/]+/g, '').toLocaleUpperCase('en-US');
}

export function ingestCatalog(rows: { row: number; code: string; name: string; value: number | null }[]): CatalogSourceRecord[] {
  return rows.map((r) => ({
    rowRef: r.row,
    rawCode: r.code,
    rawName: r.name,
    rawNumericValue: r.value,
    canonicalCode: canonicalizeCode(r.code),
  }));
}

export function analyzeQuality(records: readonly CatalogSourceRecord[]): CatalogQualityReport {
  const byName = new Map<string, string[]>();
  const canon = new Map<string, number>();
  for (const r of records) {
    byName.set(r.rawName, [...(byName.get(r.rawName) ?? []), r.rawCode]);
    canon.set(r.canonicalCode, (canon.get(r.canonicalCode) ?? 0) + 1);
  }
  return {
    total: records.length,
    uniqueCodes: new Set(records.map((r) => r.rawCode)).size,
    uniqueNames: byName.size,
    duplicateNameGroups: [...byName].filter(([, c]) => c.length > 1).map(([name, codes]) => ({ name, codes })),
    duplicateCanonicalCodes: [...canon].filter(([, n]) => n > 1).map(([c]) => c),
    codesWithEdgeWhitespace: records.filter((r) => r.rawCode !== r.rawCode.trim()).map((r) => r.rawCode),
    nonZeroValues: records.filter((r) => r.rawNumericValue !== null && r.rawNumericValue !== 0).length,
    negativeValues: records.filter((r) => (r.rawNumericValue ?? 0) < 0).length,
  };
}
