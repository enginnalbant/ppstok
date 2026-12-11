import { normalizePiText } from './pi-terminology';

export const PI_EMBEDDING_DIM = 64;

function fnv1a32(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function computePiEmbedding(text: string): number[] {
  const norm = normalizePiText(text);
  const vec = new Array<number>(PI_EMBEDDING_DIM).fill(0);
  if (!norm) return vec;

  for (const tok of norm.split(' ')) {
    vec[fnv1a32(tok) % PI_EMBEDDING_DIM] += 2.0;
    if (tok.length >= 3) {
      for (let i = 0; i <= tok.length - 3; i++) {
        vec[fnv1a32(tok.slice(i, i + 3)) % PI_EMBEDDING_DIM] += 1.0;
      }
    }
  }

  let sumSq = 0;
  for (const v of vec) sumSq += v * v;
  const normL2 = Math.sqrt(sumSq);
  if (normL2 > 1e-6) {
    for (let i = 0; i < vec.length; i++) vec[i] /= normL2;
  }
  return vec;
}

export function cosineSimilarityPi(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return Math.max(0, Math.min(1, dot));
}

export function lexicalOverlapPi(a: string, b: string): number {
  const ta = new Set(normalizePiText(a).split(' ').filter(Boolean));
  const tb = new Set(normalizePiText(b).split(' ').filter(Boolean));
  if (ta.size === 0 || tb.size === 0) return 0;
  let hits = 0;
  for (const t of ta) if (tb.has(t)) hits++;
  const union = ta.size + tb.size - hits;
  return union <= 0 ? 0 : hits / union;
}

export function hybridPiSimilarity(query: string, candidate: string): number {
  const vecSim = cosineSimilarityPi(computePiEmbedding(query), computePiEmbedding(candidate));
  const lexSim = lexicalOverlapPi(query, candidate);
  return Math.max(0, Math.min(1, 0.65 * vecSim + 0.35 * lexSim));
}
