import type {
  RagDocumentChunk,
  RagDocumentRecord,
  RagExtractedQuoteRow,
  RagSearchHit
} from '../../../models';
import { DEFAULT_RAG_ALLOWED_ROLES, passesRagPolicy, type RagSearchPolicy } from './rag-policy.utils';

export type { RagSearchPolicy };
export const RAG_EMBEDDING_MODEL = 'lexical-hash-v1';
export const RAG_EMBEDDING_MODE = 'lexical-hash';
export const RAG_EMBEDDING_DIM = 384;

const PRICE_ROW_RE =
  /([A-Z0-9][A-Z0-9\-_]{2,18})\s*[,;|\t]+\s*([^,;|\t\n]{2,60}?)\s*[,;|\t]+\s*(\d+(?:[.,]\d+)?)\s*(TRY|TL|USD|EUR|₺|\$|€)?/gi;

function tokenizeTr(text: string): string[] {
  return text.toLocaleLowerCase('tr-TR').match(/[a-z0-9çğıöşü]+/g) ?? [];
}

function fnvHash(str: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

export function computeDeterministicEmbedding(text: string, dim = RAG_EMBEDDING_DIM): number[] {
  const vec = new Array<number>(dim).fill(0);
  const tokens = tokenizeTr(text);
  if (tokens.length === 0) return vec;
  for (const tok of tokens) {
    const h = fnvHash(tok, 2166136261);
    vec[h % dim] += (h & 1) === 0 ? 1 : -1;
  }
  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0)) || 1;
  return vec.map(v => Number((v / norm).toFixed(6)));
}

function cosineSim(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) sum += a[i] * b[i];
  return sum;
}

function lexicalOverlap(query: string, text: string): number {
  const qSet = new Set(tokenizeTr(query));
  if (qSet.size === 0) return 0;
  const tSet = new Set(tokenizeTr(text));
  let hit = 0;
  qSet.forEach(tok => { if (tSet.has(tok)) hit++; });
  return hit / qSet.size;
}

function quickShaHex(input: string): string {
  const h1 = fnvHash(input, 2166136261).toString(16).padStart(8, '0');
  const h2 = fnvHash(`${input.length}:${input.slice(0, 64)}`, 275604541).toString(16).padStart(8, '0');
  return `${h1}${h2}${h1}${h2}`;
}

export function parseAndChunkDocument(input: {
  fileName: string;
  mimeType: string;
  rawText: string;
  uploadedBy?: string;
  scopeId?: string;
  allowedRoles?: string[];
  sourceVersion?: number;
  expiresAt?: string | null;
  createdAt?: string;
}): { document: RagDocumentRecord; chunks: RagDocumentChunk[] } {
  const docId = `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const rawPages = input.rawText.split(/\f|---page---|^sayfa\s*\d+[^\n]*/gim).map(p => p.trim()).filter(Boolean);
  const pages = rawPages.length > 0 ? rawPages : [input.rawText.trim() || '(Boş belge içeriği)'];
  const extractedRows: RagExtractedQuoteRow[] = [];
  const chunks: RagDocumentChunk[] = [];
  let chunkIndex = 0;

  pages.forEach((pageText, i) => {
    const pageNumber = i + 1;
    PRICE_ROW_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = PRICE_ROW_RE.exec(pageText)) !== null) {
      extractedRows.push({
        productCode: match[1].toUpperCase(),
        productName: match[2].trim(),
        unitPrice: Number(match[3].replace(',', '.')),
        currency: (match[4] || 'TRY').toUpperCase(),
        pageNumber
      });
    }
    for (let start = 0; start < pageText.length; start += 520) {
      const piece = pageText.slice(start, start + 520).trim();
      if (!piece) continue;
      chunks.push({
        id: `chk_${docId}_${chunkIndex}`,
        documentId: docId,
        fileName: input.fileName,
        chunkIndex,
        pageNumber,
        sectionHeading: `Sayfa ${pageNumber}`,
        text: piece,
        vector: computeDeterministicEmbedding(piece)
      });
      chunkIndex++;
    }
  });

  const document: RagDocumentRecord = {
    id: docId,
    scopeId: (input.scopeId || 'default').trim() || 'default',
    allowedRoles: input.allowedRoles ?? [...DEFAULT_RAG_ALLOWED_ROLES],
    sourceVersion: input.sourceVersion ?? 1,
    superseded: false,
    expiresAt: input.expiresAt ?? null,
    fileName: input.fileName,
    mimeType: input.mimeType || 'text/plain',
    fileSha256: quickShaHex(input.rawText),
    pageCount: pages.length,
    chunkCount: chunks.length,
    extractedRows: extractedRows.slice(0, 30),
    verificationStatus: 'PENDING_VERIFICATION',
    embeddingModel: RAG_EMBEDDING_MODEL,
    embeddingDimension: RAG_EMBEDDING_DIM,
    uploadedBy: input.uploadedBy || 'operator',
    createdAt: input.createdAt || new Date().toISOString()
  };

  return { document, chunks };
}

export function searchRagChunks(
  chunks: readonly RagDocumentChunk[],
  documents: readonly RagDocumentRecord[],
  query: string,
  topK = 5,
  policy?: RagSearchPolicy
): RagSearchHit[] {
  const trimmed = query.trim();
  if (!trimmed || chunks.length === 0) return [];
  const docMap = new Map(documents.map(d => [d.id, d]));
  const qVec = computeDeterministicEmbedding(trimmed);
  const scored: RagSearchHit[] = [];
  for (const ch of chunks) {
    const doc = docMap.get(ch.documentId);
    if (!doc || !passesRagPolicy(doc, policy)) continue;
    const score = 0.55 * cosineSim(qVec, ch['vector']) + 0.45 * lexicalOverlap(trimmed, ch.text || '');
    if (score > 0.08) {
      scored.push({
        chunkId: ch.id, documentId: ch.documentId, scopeId: doc['scopeId'] || 'default',
        sourceVersion: doc['sourceVersion'] || 1, fileName: ch['fileName'], pageNumber: ch['pageNumber'],
        sectionHeading: ch['sectionHeading'], score: Number(score.toFixed(4)),
        excerpt: (ch.text || '').slice(0, 280), verificationStatus: doc['verificationStatus']
      });
    }
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}
