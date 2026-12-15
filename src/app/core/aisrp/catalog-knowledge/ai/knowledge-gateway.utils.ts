/** Phase 7: Catalog AI Knowledge Gateway (retrieval-first, explainable reranking, never overrides exact). */
import { canonicalizeCode, type CatalogSourceRecord } from '../ingestion/catalog-ingest.utils';
import { CatalogCodeResolver } from '../code-intelligence/code-resolver.utils';
import { CatalogHybridIndex } from '../indexing/hybrid-index.utils';
import { CatalogKnowledgeGraph } from '../graph/catalog-graph.utils';
import { buildVariantProfile } from '../attributes/attribute-intelligence.utils';

export type GatewayStatus = 'exact_match' | 'probable_match' | 'ambiguous_match' | 'unmatched';

export interface RankedProductCandidate {
  readonly record: CatalogSourceRecord;
  readonly score: number;
  readonly evidence: readonly string[];
}

export interface GatewayResolution {
  readonly status: GatewayStatus;
  readonly selected: CatalogSourceRecord | null;
  readonly candidates: readonly RankedProductCandidate[];
  readonly usedAiReranker: boolean;
  readonly requiresConfirmation: boolean;
}

export class CatalogAiKnowledgeGateway {
  private readonly codeResolver: CatalogCodeResolver;
  private readonly hybridIndex: CatalogHybridIndex;
  private readonly graph: CatalogKnowledgeGraph;

  constructor(
    codeResolver: CatalogCodeResolver,
    hybridIndex: CatalogHybridIndex,
    graph: CatalogKnowledgeGraph,
  ) {
    this.codeResolver = codeResolver;
    this.hybridIndex = hybridIndex;
    this.graph = graph;
  }

  resolve(rawInput: string, topK = 10): GatewayResolution {
    const trimmed = rawInput.trim();
    if (!trimmed) return { status: 'unmatched', selected: null, candidates: [], usedAiReranker: false, requiresConfirmation: false };

    // Stage 1: Exact verified code always wins and bypasses AI.
    const codeMatch = this.codeResolver.resolve(trimmed);
    if (codeMatch.status === 'exact') {
      const rec = codeMatch.records[0];
      return {
        status: 'exact_match', selected: rec,
        candidates: [{ record: rec, score: 1.0, evidence: ['exact_identifier_match', ...(codeMatch.family ? [`family:${codeMatch.family}`] : [])] }],
        usedAiReranker: false, requiresConfirmation: false,
      };
    }

    // Stage 1b: Contextual OCR code correction candidate (requires confirmation).
    if (codeMatch.status === 'corrected' || codeMatch.status === 'ambiguous') {
      const candidates = codeMatch.records.map((rec) => ({
        record: rec, score: 0.84, evidence: ['ocr_contextual_code_candidate'],
      }));
      return {
        status: candidates.length === 1 ? 'probable_match' : 'ambiguous_match',
        selected: candidates.length === 1 ? candidates[0].record : null,
        candidates, usedAiReranker: false, requiresConfirmation: true,
      };
    }

    // Stage 2: Bounded retrieval (lexical + vector) + attribute + graph reranking.
    const retrieved = this.hybridIndex.search(trimmed, topK);
    if (retrieved.length === 0) {
      return { status: 'unmatched', selected: null, candidates: [], usedAiReranker: true, requiresConfirmation: false };
    }

    const qAttrs = new Set(buildVariantProfile(trimmed).attributes.map((a) => `${a.key}=${a.normalizedValue}`));
    const ranked: RankedProductCandidate[] = retrieved.map((c) => {
      const evidence: string[] = [`lexical:${c.lexicalScore.toFixed(2)}`, `semantic:${c.vectorScore.toFixed(2)}`];
      let bonus = 0;
      const cAttrs = buildVariantProfile(c.record.rawName).attributes.map((a) => `${a.key}=${a.normalizedValue}`);
      const attrHits = cAttrs.filter((a) => qAttrs.has(a));
      if (attrHits.length > 0) {
        bonus += Math.min(0.2, attrHits.length * 0.08);
        evidence.push(`attributes:${attrHits.join(',')}`);
      }
      const famEdges = this.graph.getOutgoing(`prod:${canonicalizeCode(c.record.rawCode)}`, 'BELONGS_TO_FAMILY');
      if (famEdges.length > 0) evidence.push(`graph_family:${famEdges[0].target.replace('fam:', '')}`);
      const score = Number(Math.min(0.96, c.combinedScore + bonus).toFixed(4));
      return { record: c.record, score, evidence };
    }).sort((a, b) => b.score - a.score);

    const [first, second] = ranked;
    const isAmbiguous = second !== undefined && first.score - second.score < 0.08;
    if (isAmbiguous) {
      return { status: 'ambiguous_match', selected: null, candidates: ranked, usedAiReranker: true, requiresConfirmation: true };
    }
    const status: GatewayStatus = first.score >= 0.72 ? 'probable_match' : 'ambiguous_match';
    return { status, selected: status === 'probable_match' ? first.record : null, candidates: ranked, usedAiReranker: true, requiresConfirmation: true };
  }
}
