import type { ProductIdentifierRecord, StokKarti } from '../../../models';
import {
  extractAttributesRecord, normalizeBarcodeCanonical, normalizeProductName,
  normalizeSkuCanonical, parseTechnicalQueryAttributes, type TechnicalQueryAttributes
} from '../identity/normalizer.utils';

export interface IndexedProductMeta {
  product: StokKarti; normalizedName: string; normalizedCode: string;
  attributes: TechnicalQueryAttributes; attrRecord: Record<string, string>;
  tokens: Set<string>; trigrams: Set<string>; vector: number[];
}

export interface IndexedMatchHit {
  productId: string; score: number; matchedTerms: string[]; matchedAttributes?: Record<string, string>;
}

export interface AisrpIndexFabric {
  tenantId: string; builtAt: string; vectorDim: number;
  productsById: Map<string, IndexedProductMeta>;
  exactMap: Map<string, ProductIdentifierRecord[]>;
  tokenIndex: Map<string, Set<string>>;
  prefixIndex: Map<string, Set<string>>;
  trigramIndex: Map<string, Set<string>>;
}

const VECTOR_DIM = 64;

function fnv1aHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) hash = Math.imul(hash ^ input.charCodeAt(i), 16777619);
  return hash >>> 0;
}

export function extractTrigrams(text: string): Set<string> {
  const norm = normalizeProductName(text).replace(/\s+/g, ' ');
  const out = new Set<string>();
  if (!norm) return out;
  const padded = ` ${norm} `;
  for (let i = 0; i <= padded.length - 3; i++) out.add(padded.slice(i, i + 3));
  return out;
}

export function computeSemanticVector(
  text: string, attrs?: TechnicalQueryAttributes, extraTerms: readonly string[] = [], dim = VECTOR_DIM
): number[] {
  const vec = new Array<number>(dim).fill(0);
  const parsed = attrs ?? parseTechnicalQueryAttributes(text);
  const add = (key: string, weight: number): void => {
    const h = fnv1aHash(key);
    vec[h % dim] += ((h & 1) === 0 ? 1 : -1) * weight;
  };
  for (const tok of parsed.tokens) if (tok.length >= 2) add(`tok:${tok}`, 1.0);
  for (const extra of extraTerms) { const n = normalizeProductName(extra); if (n) add(`ext:${n}`, 1.1); }
  for (const [k, v] of Object.entries(extractAttributesRecord(parsed))) add(`attr:${k}=${v.toLowerCase()}`, 2.4);
  for (const tg of extractTrigrams(text)) add(`tg:${tg}`, 0.35);
  const mag = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
  return mag > 0 ? vec.map((v) => v / mag) : vec;
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) dot += a[i] * b[i];
  return Math.max(0, Math.min(1, dot));
}

function addSet(map: Map<string, Set<string>>, key: string, id: string): void {
  if (!key) return;
  const set = map.get(key) ?? new Set<string>();
  set.add(id);
  map.set(key, set);
}

export function buildAisrpIndexFabric(
  products: readonly StokKarti[], identifiers: readonly ProductIdentifierRecord[], tenantId = 'default'
): AisrpIndexFabric {
  const productsById = new Map<string, IndexedProductMeta>();
  const exactMap = new Map<string, ProductIdentifierRecord[]>();
  const tokenIndex = new Map<string, Set<string>>();
  const prefixIndex = new Map<string, Set<string>>();
  const trigramIndex = new Map<string, Set<string>>();

  for (const product of products) {
    const composite = [product.productName, product.productCode, product.sku, product.mpn, product.category, product.manufacturer, product.specs, product.description].filter(Boolean).join(' ');
    const attributes = parseTechnicalQueryAttributes(composite);
    const attrRecord = extractAttributesRecord(attributes);
    const tokens = new Set<string>([...attributes.tokens, ...Object.values(attrRecord).map((v) => v.toLowerCase())]);
    const trigrams = extractTrigrams(`${product.productName} ${product.productCode} ${product.mpn ?? ''}`);
    const vector = computeSemanticVector(composite, attributes, [product.category ?? '', product.manufacturer ?? '', ...(product.tags ?? [])], VECTOR_DIM);
    productsById.set(product.id, { product, normalizedName: normalizeProductName(product.productName), normalizedCode: normalizeSkuCanonical(product.productCode), attributes, attrRecord, tokens, trigrams, vector });
    for (const tok of tokens) {
      addSet(tokenIndex, tok, product.id);
      for (let len = 2; len <= Math.min(tok.length, 6); len++) addSet(prefixIndex, tok.slice(0, len), product.id);
    }
    for (const tg of trigrams) addSet(trigramIndex, tg, product.id);
  }
  for (const rec of identifiers) {
    if (!rec.isActive || rec.tenantId !== tenantId) continue;
    exactMap.set(rec.canonicalValue, [...(exactMap.get(rec.canonicalValue) ?? []), rec]);
  }
  return { tenantId, builtAt: new Date().toISOString(), vectorDim: VECTOR_DIM, productsById, exactMap, tokenIndex, prefixIndex, trigramIndex };
}

export function queryExact(fabric: AisrpIndexFabric, rawValue: string): ProductIdentifierRecord[] {
  const seen = new Set<string>();
  const results: ProductIdentifierRecord[] = [];
  for (const key of new Set([normalizeBarcodeCanonical(rawValue), normalizeSkuCanonical(rawValue), normalizeProductName(rawValue)])) {
    if (!key) continue;
    for (const rec of fabric.exactMap.get(key) ?? []) if (!seen.has(rec.id)) { seen.add(rec.id); results.push(rec); }
  }
  return results;
}

export function queryPrefixTokens(fabric: AisrpIndexFabric, query: string, limit = 25): IndexedMatchHit[] {
  const attrs = parseTechnicalQueryAttributes(query);
  const qTokens = Array.from(new Set([...attrs.tokens, ...Object.values(extractAttributesRecord(attrs)).map((v) => v.toLowerCase())])).filter((t) => t.length >= 2);
  if (qTokens.length === 0) return [];
  const scores = new Map<string, { score: number; terms: Set<string> }>();
  const bump = (id: string, delta: number, term: string, skipIf?: string): void => {
    const e = scores.get(id) ?? { score: 0, terms: new Set<string>() };
    if (skipIf && e.terms.has(skipIf)) return;
    e.score += delta; e.terms.add(term); scores.set(id, e);
  };
  for (const tok of qTokens) {
    for (const id of fabric.tokenIndex.get(tok) ?? []) bump(id, 1.0, tok);
    const pfx = tok.slice(0, Math.min(tok.length, 6));
    for (const id of fabric.prefixIndex.get(pfx) ?? []) bump(id, 0.55, pfx, tok);
  }
  return Array.from(scores.entries()).map(([productId, d]) => ({ productId, score: Math.min(1, d.score / qTokens.length), matchedTerms: Array.from(d.terms) })).sort((a, b) => b.score - a.score).slice(0, limit);
}

export function queryTrigramFuzzy(fabric: AisrpIndexFabric, query: string, limit = 25, minScore = 0.15): IndexedMatchHit[] {
  const qTrigrams = extractTrigrams(query);
  if (qTrigrams.size === 0) return [];
  const counts = new Map<string, number>();
  for (const tg of qTrigrams) for (const id of fabric.trigramIndex.get(tg) ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
  const hits: IndexedMatchHit[] = [];
  for (const [productId, inter] of counts.entries()) {
    const meta = fabric.productsById.get(productId);
    const dice = meta ? (2 * inter) / (qTrigrams.size + meta.trigrams.size) : 0;
    if (dice >= minScore) hits.push({ productId, score: Math.min(1, dice), matchedTerms: [`trigram:${inter}`] });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function querySemanticVector(fabric: AisrpIndexFabric, query: string, limit = 25, minScore = 0.15): IndexedMatchHit[] {
  const qAttrs = parseTechnicalQueryAttributes(query);
  const qAttrRec = extractAttributesRecord(qAttrs);
  const qVec = computeSemanticVector(query, qAttrs, [], fabric.vectorDim);
  const attrKeys = Object.keys(qAttrRec).length;
  const hits: IndexedMatchHit[] = [];
  for (const [productId, meta] of fabric.productsById.entries()) {
    const matchedAttributes: Record<string, string> = {};
    for (const [k, v] of Object.entries(qAttrRec)) if (meta.attrRecord[k]?.toLowerCase() === v.toLowerCase()) matchedAttributes[k] = v;
    const score = Math.min(1, cosineSimilarity(qVec, meta.vector) * 0.8 + (attrKeys > 0 ? (Object.keys(matchedAttributes).length / attrKeys) * 0.25 : 0));
    if (score >= minScore) hits.push({ productId, score, matchedTerms: Object.entries(matchedAttributes).map(([k, v]) => `${k}=${v}`), matchedAttributes });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
