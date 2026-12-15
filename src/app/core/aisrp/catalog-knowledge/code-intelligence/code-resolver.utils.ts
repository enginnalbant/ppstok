/** Phase 2: exact resolver + contextual OCR confusion correction. Exact verified IDs always win. */
import { canonicalizeCode, type CatalogSourceRecord } from '../ingestion/catalog-ingest.utils';
import { familyFor, profileOf } from './code-grammar.utils';
import { normalizeProductName } from '../../identity/normalizer.utils';

export type CodeMatchStatus = 'exact' | 'corrected' | 'ambiguous' | 'unresolved';

export interface CodeMatch {
  status: CodeMatchStatus;
  records: CatalogSourceRecord[];
  family: string | null;
  /** Corrections applied (position, from, to) when status is corrected/ambiguous. */
  corrections: { position: number; from: string; to: string }[][];
}

const TO_DIGIT: Record<string, string> = { O: '0', I: '1', L: '1', S: '5', B: '8', Z: '2' };
const TO_LETTER: Record<string, string> = { '0': 'O', '1': 'I', '5': 'S', '8': 'B', '2': 'Z' };

export class CatalogCodeResolver {
  private readonly byCode = new Map<string, CatalogSourceRecord>();
  private readonly byBarcode = new Map<string, CatalogSourceRecord[]>();
  private readonly byName = new Map<string, CatalogSourceRecord[]>();
  private readonly shapes = new Map<string, Set<string>>();
  private readonly letterPositions = new Map<string, Set<number>>();

  constructor(records: readonly CatalogSourceRecord[]) {
    for (const r of records) {
      this.byCode.set(r.canonicalCode, r);
      if (r.canonicalBarcode) this.byBarcode.set(r.canonicalBarcode, [...(this.byBarcode.get(r.canonicalBarcode) ?? []), r]);
      const nameKey = normalizeProductName(r.rawName);
      this.byName.set(nameKey, [...(this.byName.get(nameKey) ?? []), r]);
      const p = profileOf(r.canonicalCode);
      const k = String(p.length);
      const set = this.shapes.get(k) ?? new Set<string>();
      set.add(p.shape);
      this.shapes.set(k, set);
    }
  }

  resolve(input: string): CodeMatch {
    const canon = canonicalizeCode(input);
    const hit = this.byCode.get(canon);
    if (hit) return { status: 'exact', records: [hit], family: familyFor(profileOf(canon)), corrections: [] };

    const barcodeHits = this.byBarcode.get(input.normalize('NFKC').replace(/\\s+/g, '').toLocaleUpperCase('en-US')) ?? [];
    if (barcodeHits.length > 0) return this.exactOrAmbiguous(barcodeHits);

    const nameHits = this.byName.get(normalizeProductName(input)) ?? [];
    if (nameHits.length > 0) return this.exactOrAmbiguous(nameHits);

    if (!/^[A-Z0-9._/-]{3,28}$/i.test(input.trim()) || !/\\d/.test(input)) {
      return { status: 'unresolved', records: [], family: null, corrections: [] };
    }
    return this.resolveWithOcrCorrection(canon);
  }

  private exactOrAmbiguous(records: CatalogSourceRecord[]): CodeMatch {
    const unique = [...new Map(records.map(record => [record.rawCode, record])).values()];
    return {
      status: unique.length === 1 ? 'exact' : 'ambiguous',
      records: unique,
      family: unique.length === 1 ? familyFor(profileOf(unique[0].canonicalCode)) : null,
      corrections: []
    };
  }

  private resolveWithOcrCorrection(canon: string): CodeMatch {
    const found = new Map<string, CodeMatch['corrections'][number]>();
    for (const shape of this.shapes.get(String(canon.length)) ?? []) {
      const fixed = this.applyShape(canon, shape);
      if (fixed && fixed.code !== canon && this.byCode.has(fixed.code)) found.set(fixed.code, fixed.changes);
    }
    const records = [...found.keys()].map((c) => this.byCode.get(c)!);
    const status: CodeMatchStatus = records.length === 0 ? 'unresolved' : records.length === 1 ? 'corrected' : 'ambiguous';
    const family = records.length === 1 ? familyFor(profileOf(records[0].canonicalCode)) : null;
    return { status, records, family, corrections: [...found.values()] };
  }

  /** Substitute only where the pattern requires a digit/letter and the char is a known confusion. */
  private applyShape(canon: string, shape: string) {
    const changes: { position: number; from: string; to: string }[] = [];
    let out = '';
    for (let i = 0; i < canon.length; i++) {
      const ch = canon[i];
      const want = shape[i];
      let to = ch;
      if (want === '9' && /[A-Z]/.test(ch)) to = TO_DIGIT[ch] ?? '';
      else if (want === 'A' && /\d/.test(ch)) to = TO_LETTER[ch] ?? '';
      if (!to) return null;
      if (to !== ch) changes.push({ position: i, from: ch, to });
      out += to;
    }
    return { code: out, changes };
  }
}
