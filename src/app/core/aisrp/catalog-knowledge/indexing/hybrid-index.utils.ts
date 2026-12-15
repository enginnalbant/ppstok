/** Phase 6: Hybrid Index Engine (exact + lexical/trigram + compact vector + local projection + outbox). */
import type { CatalogSourceRecord } from '../ingestion/catalog-ingest.utils';
import { expandQueryWithAliases, foldTurkishToAscii, parseProductName } from '../language-intelligence/name-intelligence.utils';
import { buildVariantProfile } from '../attributes/attribute-intelligence.utils';

export interface LocalCatalogProjection {
  readonly canonicalCode: string;
  readonly rawCode: string;
  readonly rawName: string;
  readonly foldedName: string;
  readonly family: string | null;
  readonly attrSignature: string;
}

export interface HybridCandidate {
  readonly record: CatalogSourceRecord;
  readonly lexicalScore: number;
  readonly vectorScore: number;
  readonly combinedScore: number;
  readonly matchedTokens: readonly string[];
}

export interface OutboxSyncJob {
  readonly jobId: string;
  readonly eventType: 'product_upserted' | 'alias_approved' | 'graph_updated';
  readonly entityKey: string;
  readonly createdAt: number;
  readonly status: 'pending' | 'processed';
}

function trigrams(text: string): Set<string> {
  const s = `  ${text} `;
  const set = new Set<string>();
  for (let i = 0; i <= s.length - 3; i++) set.add(s.slice(i, i + 3));
  return set;
}

/** Deterministic 32-dim hashed trigram vector for offline/local semantic approximation (BGE-M3 runs server-side). */
function compactVector(text: string): Float32Array {
  const vec = new Float32Array(32);
  for (const tri of trigrams(text)) {
    let h = 2166136261;
    for (let i = 0; i < tri.length; i++) h = Math.imul(h ^ tri.charCodeAt(i), 16777619);
    vec[Math.abs(h) % 32] += 1;
  }
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
  const inv = norm > 0 ? 1 / Math.sqrt(norm) : 0;
  for (let i = 0; i < vec.length; i++) vec[i] *= inv;
  return vec;
}

function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

export class CatalogHybridIndex {
  private readonly exact = new Map<string, CatalogSourceRecord>();
  private readonly inverted = new Map<string, Set<string>>();
  private readonly vectors = new Map<string, Float32Array>();
  private readonly projections = new Map<string, LocalCatalogProjection>();
  private readonly outbox: OutboxSyncJob[] = [];

  indexCatalog(records: readonly CatalogSourceRecord[]): void {
    for (const r of records) this.upsertRecord(r);
  }

  upsertRecord(r: CatalogSourceRecord): void {
    this.exact.set(r.canonicalCode, r);
    const parsed = parseProductName(r.rawName);
    const variant = buildVariantProfile(r.rawName);
    this.projections.set(r.canonicalCode, {
      canonicalCode: r.canonicalCode, rawCode: r.rawCode, rawName: r.rawName,
      foldedName: parsed.asciiFolded, family: parsed.productFamily, attrSignature: variant.signature,
    });
    for (const tok of parsed.tokens) {
      const bucket = this.inverted.get(tok) ?? new Set<string>();
      bucket.add(r.canonicalCode);
      this.inverted.set(tok, bucket);
    }
    this.vectors.set(r.canonicalCode, compactVector(`${parsed.asciiFolded} ${variant.signature}`));
    this.outbox.push({
      jobId: `outbox-${this.outbox.length + 1}`, eventType: 'product_upserted',
      entityKey: r.canonicalCode, createdAt: Date.now(), status: 'pending',
    });
  }

  exactLookup(canonicalCode: string): CatalogSourceRecord | undefined {
    return this.exact.get(canonicalCode);
  }

  search(query: string, topK = 15): HybridCandidate[] {
    const variants = expandQueryWithAliases(query);
    const qTokens = [...new Set(variants.flatMap((v) => foldTurkishToAscii(v).split(/[\s\-()/]+/).filter(Boolean)))];
    const qVec = compactVector(foldTurkishToAscii(query));
    const candidateKeys = new Set<string>();
    for (const t of qTokens) {
      for (const k of this.inverted.get(t) ?? []) candidateKeys.add(k);
    }
    const pool = candidateKeys.size > 0 ? [...candidateKeys] : [...this.exact.keys()];
    const scored: HybridCandidate[] = [];
    for (const key of pool) {
      const rec = this.exact.get(key)!;
      const proj = this.projections.get(key)!;
      const matchedTokens = qTokens.filter((t) => proj.foldedName.includes(t));
      const lexicalScore = qTokens.length > 0 ? matchedTokens.length / qTokens.length : 0;
      const vectorScore = cosine(qVec, this.vectors.get(key)!);
      const combinedScore = Number((lexicalScore * 0.65 + vectorScore * 0.35).toFixed(4));
      if (combinedScore > 0.15) scored.push({ record: rec, lexicalScore, vectorScore, combinedScore, matchedTokens });
    }
    return scored.sort((a, b) => b.combinedScore - a.combinedScore).slice(0, topK);
  }

  exportLocalProjection(): LocalCatalogProjection[] {
    return [...this.projections.values()];
  }

  getPendingOutboxCount(): number {
    return this.outbox.filter((j) => j.status === 'pending').length;
  }
}
