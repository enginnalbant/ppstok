import type { AisrpFeedbackRecord, MatchStage, ResolutionCandidate, ResolutionEvidence } from '../../../models';
import {
  extractAttributesRecord, normalizeProductName, normalizeSkuCanonical,
  parseTechnicalQueryAttributes, type TechnicalQueryAttributes
} from '../identity/normalizer.utils';
import {
  queryExact, queryPrefixTokens, querySemanticVector, queryTrigramFuzzy, type AisrpIndexFabric
} from '../indexing/multi-layer-index.utils';
import { getRelatedProductContext, type ProductKnowledgeGraph } from '../graph/knowledge-graph.utils';

export interface AiRerankRequest {
  query: string;
  tenantId: string;
  candidates: ResolutionCandidate[];
  attributes: TechnicalQueryAttributes;
  maxCandidates?: number;
}

export interface AiRerankProvider {
  readonly name: string;
  rerank(request: AiRerankRequest): ResolutionCandidate[];
}

export interface UniversalSearchOptions {
  tenantId?: string;
  limit?: number;
  graph?: ProductKnowledgeGraph;
  feedbackRecords?: readonly AisrpFeedbackRecord[];
  provider?: AiRerankProvider;
}

export interface UniversalSearchResult {
  query: string;
  parsedAttributes: TechnicalQueryAttributes;
  candidates: ResolutionCandidate[];
  summaryTr: string;
  summaryEn: string;
  aiUsed: boolean;
}

function clampBound(maxCandidates?: number): number {
  return Math.min(30, Math.max(10, maxCandidates ?? 20));
}

function computeAttributeAlignment(
  queryAttrs: Record<string, string>, productAttrs: Record<string, string>
): { ratio: number; matched: Record<string, string>; conflicts: number } {
  const keys = Object.keys(queryAttrs);
  if (keys.length === 0) return { ratio: 0, matched: {}, conflicts: 0 };
  const matched: Record<string, string> = {};
  let conflicts = 0;
  for (const k of keys) {
    const pv = productAttrs[k]?.toLowerCase();
    if (pv && pv === queryAttrs[k].toLowerCase()) matched[k] = queryAttrs[k];
    else if (pv) conflicts++;
  }
  return { ratio: Object.keys(matched).length / keys.length, matched, conflicts };
}

export function rerankCandidatesWithEvidence(
  request: AiRerankRequest, fabric: AisrpIndexFabric, graph?: ProductKnowledgeGraph,
  feedbackRecords: readonly AisrpFeedbackRecord[] = [], provider?: AiRerankProvider
): ResolutionCandidate[] {
  const bound = clampBound(request.maxCandidates);
  const bounded = request.candidates.slice(0, bound);
  if (provider) return provider.rerank({ ...request, candidates: bounded, maxCandidates: bound }).slice(0, bound);
  const qNorm = normalizeProductName(request.query);
  const qSku = normalizeSkuCanonical(request.query);
  const qAttrRec = extractAttributesRecord(request.attributes);
  const verifiedFb = feedbackRecords.filter((fb) => fb.tenantId === request.tenantId && fb.verificationStatus === 'verified');

  const rescored = bounded.map((cand) => {
    const meta = fabric.productsById.get(cand.productId);
    if (!meta) return cand;
    const evidences: ResolutionEvidence[] = [...cand.evidences];
    let bonus = 0;
    if (meta.product.mpn && normalizeSkuCanonical(meta.product.mpn) === qSku) {
      bonus += 0.35;
      evidences.push({ stage: 'exact_sku_mpn', label: 'MPN Match', detail: meta.product.mpn, score: 0.95, verified: true });
    }
    const align = computeAttributeAlignment(qAttrRec, meta.attrRecord);
    if (Object.keys(align.matched).length > 0) {
      bonus += align.ratio * 0.28 - align.conflicts * 0.14;
      evidences.push({
        stage: 'ai_rerank', label: 'Technical Attributes',
        detail: Object.entries(align.matched).map(([k, v]) => `${k}=${v}`).join(', '),
        score: Math.max(0, Math.min(1, align.ratio)), verified: false
      });
    } else if (align.conflicts > 0) bonus -= align.conflicts * 0.14;
    if (meta.product.category && qNorm.includes(normalizeProductName(meta.product.category))) {
      bonus += 0.08;
      evidences.push({ stage: 'ai_rerank', label: 'Category Alignment', detail: meta.product.category, score: 0.75, verified: false });
    }
    let graphRelations: string[] | undefined;
    if (graph) {
      const ctx = getRelatedProductContext(graph, cand.productId);
      if (ctx.relations.length > 0) {
        graphRelations = ctx.relations;
        if (ctx.relations.some((r) => r.endsWith(':verified'))) {
          bonus += 0.04;
          evidences.push({ stage: 'graph_context', label: 'Verified Graph Context', detail: ctx.relations.slice(0, 3).join('; '), score: 0.7, verified: true });
        }
      }
    }
    if (verifiedFb.some((fb) => fb.selectedProductId === cand.productId && normalizeProductName(fb.originalInput) === qNorm)) {
      bonus += 0.12;
      evidences.push({ stage: 'ai_rerank', label: 'Approved Feedback Prior', detail: 'Verified historical selection', score: 0.88, verified: true });
    }
    return {
      ...cand, score: Number(Math.max(0, Math.min(0.99, cand.score + bonus)).toFixed(4)),
      matchStage: (bonus > 0 ? 'ai_rerank' : cand.matchStage) as MatchStage, evidences,
      matchedAttributes: Object.keys(align.matched).length > 0 ? align.matched : cand.matchedAttributes, graphRelations
    };
  });
  return rescored.sort((a, b) => b.score - a.score || a.productId.localeCompare(b.productId)).slice(0, bound);
}

export function universalSemanticStockSearch(
  query: string, fabric: AisrpIndexFabric, options: UniversalSearchOptions = {}
): UniversalSearchResult {
  const tenantId = options.tenantId ?? fabric.tenantId;
  const limit = clampBound(options.limit);
  const parsedAttributes = parseTechnicalQueryAttributes(query);
  const pool = new Map<string, ResolutionCandidate>();
  const merge = (productId: string, stage: MatchStage, score: number, label: string, detail: string, verified: boolean): void => {
    const meta = fabric.productsById.get(productId);
    if (!meta) return;
    const ev: ResolutionEvidence = { stage, label, detail, score: Number(score.toFixed(4)), verified };
    const existing = pool.get(productId);
    if (!existing) {
      pool.set(productId, {
        productId, productCode: meta.product.productCode, productName: meta.product.productName,
        category: meta.product.category, unit: meta.product.unit, score: Number(score.toFixed(4)), matchStage: stage, evidences: [ev]
      });
      return;
    }
    existing.evidences.push(ev);
    existing.score = Number(Math.min(0.96, existing.score * 0.65 + score * 0.55).toFixed(4));
  };

  for (const r of queryExact(fabric, query)) merge(r.productId, 'exact_sku_mpn', 0.92, `${r.scheme} Exact`, r.canonicalValue, r.verificationStatus === 'verified');
  for (const h of queryPrefixTokens(fabric, query, limit)) merge(h.productId, 'prefix_token', h.score * 0.72, 'Prefix/Token Match', h.matchedTerms.join(', '), false);
  for (const h of queryTrigramFuzzy(fabric, query, limit)) merge(h.productId, 'trigram_fuzzy', h.score * 0.7, 'Trigram Similarity', h.matchedTerms.join(', '), false);
  for (const h of querySemanticVector(fabric, query, limit)) merge(h.productId, 'semantic_vector', h.score * 0.78, 'Semantic Vector', h.matchedTerms.join(', ') || 'vector_cosine', false);

  const preRanked = Array.from(pool.values()).sort((a, b) => b.score - a.score).slice(0, limit);
  const candidates = rerankCandidatesWithEvidence(
    { query, tenantId, candidates: preRanked, attributes: parsedAttributes, maxCandidates: limit },
    fabric, options.graph, options.feedbackRecords ?? [], options.provider
  );
  const top = candidates[0];
  const summaryTr = top ? `"${query}" için ${candidates.length} aday bulundu; en güçlü: ${top.productCode} (%${Math.round(top.score * 100)}).` : `"${query}" için stok eşleşmesi bulunamadı.`;
  const summaryEn = top ? `Found ${candidates.length} candidates for "${query}"; top match: ${top.productCode} (${Math.round(top.score * 100)}%).` : `No matching stock items found for "${query}".`;
  return { query, parsedAttributes, candidates, summaryTr, summaryEn, aiUsed: true };
}
