/** Phase 5: Catalog Knowledge Graph with provenance, evidence, confidence & verification guardrails. */
import type { CatalogSourceRecord } from '../ingestion/catalog-ingest.utils';
import { familyFor, profileOf } from '../code-intelligence/code-grammar.utils';
import { parseProductName, type VerificationStatus } from '../language-intelligence/name-intelligence.utils';
import { extractTechnicalAttributes } from '../attributes/attribute-intelligence.utils';

export type GraphNodeType = 'product' | 'family' | 'identifier' | 'category' | 'attribute' | 'material' | 'color' | 'variant';
export type GraphRelationType =
  | 'BELONGS_TO_FAMILY' | 'HAS_IDENTIFIER' | 'HAS_ATTRIBUTE' | 'HAS_VARIANT'
  | 'MADE_OF' | 'HAS_COLOR' | 'COMPONENT_OF' | 'SIMILAR_TO' | 'SUBSTITUTE_FOR';

export interface CatalogGraphNode {
  readonly id: string;
  readonly nodeType: GraphNodeType;
  readonly label: string;
}

export interface CatalogGraphEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly relationType: GraphRelationType;
  readonly evidence: string;
  readonly confidence: number;
  readonly creationMethod: 'deterministic_rule' | 'catalog_import' | 'ai_inference' | 'manual';
  readonly verificationStatus: VerificationStatus;
}

export class CatalogKnowledgeGraph {
  private readonly nodes = new Map<string, CatalogGraphNode>();
  private readonly edges: CatalogGraphEdge[] = [];
  private readonly outgoing = new Map<string, CatalogGraphEdge[]>();

  addNode(node: CatalogGraphNode): void {
    if (!this.nodes.has(node.id)) this.nodes.set(node.id, node);
  }

  addEdge(edge: CatalogGraphEdge): void {
    // Safety guardrail: AI-inferred edges can never auto-create verified SUBSTITUTE_FOR.
    const status: VerificationStatus =
      edge.creationMethod === 'ai_inference' && edge.relationType === 'SUBSTITUTE_FOR'
        ? 'pending_review'
        : edge.verificationStatus;
    const safeEdge: CatalogGraphEdge = { ...edge, verificationStatus: status };
    this.edges.push(safeEdge);
    const list = this.outgoing.get(safeEdge.source) ?? [];
    list.push(safeEdge);
    this.outgoing.set(safeEdge.source, list);
  }

  buildFromCatalog(records: readonly CatalogSourceRecord[]): void {
    for (const r of records) {
      const pid = `prod:${r.canonicalCode}`;
      const idNode = `id:${r.canonicalCode}`;
      this.addNode({ id: pid, nodeType: 'product', label: r.rawName });
      this.addNode({ id: idNode, nodeType: 'identifier', label: r.rawCode });
      this.addEdge({
        id: `e:${pid}:id`, source: pid, target: idNode, relationType: 'HAS_IDENTIFIER',
        evidence: `source_row:${r.rowRef}`, confidence: 1.0, creationMethod: 'catalog_import', verificationStatus: 'verified',
      });

      const fam = familyFor(profileOf(r.canonicalCode)) ?? parseProductName(r.rawName).productFamily;
      if (fam) {
        const fid = `fam:${fam}`;
        this.addNode({ id: fid, nodeType: 'family', label: fam });
        this.addEdge({
          id: `e:${pid}:fam`, source: pid, target: fid, relationType: 'BELONGS_TO_FAMILY',
          evidence: 'full_profile_or_name', confidence: 0.95, creationMethod: 'deterministic_rule', verificationStatus: 'verified',
        });
      }

      for (const attr of extractTechnicalAttributes(r.rawName)) {
        const aid = `attr:${attr.key}:${attr.normalizedValue}`;
        const nodeType: GraphNodeType = attr.group === 'material' ? 'material' : attr.group === 'color' ? 'color' : 'attribute';
        const relationType: GraphRelationType = attr.group === 'material' ? 'MADE_OF' : attr.group === 'color' ? 'HAS_COLOR' : 'HAS_ATTRIBUTE';
        this.addNode({ id: aid, nodeType, label: `${attr.key}=${attr.normalizedValue}` });
        this.addEdge({
          id: `e:${pid}:${aid}`, source: pid, target: aid, relationType,
          evidence: `parsed:${attr.rawExpression}`, confidence: 0.92, creationMethod: 'deterministic_rule', verificationStatus: 'verified',
        });
      }
    }
  }

  getOutgoing(nodeId: string, relationType?: GraphRelationType): readonly CatalogGraphEdge[] {
    const all = this.outgoing.get(nodeId) ?? [];
    return relationType ? all.filter((e) => e.relationType === relationType) : all;
  }

  getStats(): { nodeCount: number; edgeCount: number; familyCount: number } {
    let familyCount = 0;
    for (const n of this.nodes.values()) if (n.nodeType === 'family') familyCount++;
    return { nodeCount: this.nodes.size, edgeCount: this.edges.length, familyCount };
  }
}
