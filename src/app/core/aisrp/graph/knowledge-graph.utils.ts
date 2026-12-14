import type { AisrpGraphEdge, AisrpGraphNode, AisrpGraphNodeType, AisrpGraphRelationType, ProductIdentifierRecord, StokKarti, VerificationStatus } from '../../../models';
import { extractAttributesRecord, parseTechnicalQueryAttributes } from '../identity/normalizer.utils';

export interface ProductKnowledgeGraph {
  tenantId: string; nodes: Map<string, AisrpGraphNode>; edges: AisrpGraphEdge[];
  outgoing: Map<string, AisrpGraphEdge[]>; incoming: Map<string, AisrpGraphEdge[]>;
}

export interface KnowledgeGraphBuildInput {
  tenantId?: string; products: readonly StokKarti[]; identifiers?: readonly ProductIdentifierRecord[];
  warehouses?: ReadonlyArray<{ productId: string; warehouseId: string; locationId?: string }>;
  batches?: ReadonlyArray<{ productId: string; batchNumber: string; serialNumber?: string }>;
  explicitSubstitutes?: ReadonlyArray<{ fromProductId: string; toProductId: string; source?: string; verificationStatus?: VerificationStatus }>;
  nowIso?: string;
}

export interface GraphTraversalOptions {
  maxDepth?: number; allowedRelations?: readonly AisrpGraphRelationType[];
  verifiedOnly?: boolean; direction?: 'outgoing' | 'incoming' | 'both';
}

export interface GraphTraversalResult {
  rootNodeId: string; visitedNodes: AisrpGraphNode[];
  traversedEdges: AisrpGraphEdge[]; depthByNodeId: Record<string, number>;
}

export function makeGraphNodeId(nodeType: AisrpGraphNodeType, entityId: string): string { return `${nodeType}:${entityId}`; }

export function addGraphEdgeSafe(graph: ProductKnowledgeGraph, edge: AisrpGraphEdge): boolean {
  if (edge.tenantId !== graph.tenantId) return false;
  if (edge.relationType === 'SUBSTITUTE_FOR' && (edge.source === 'inferred_similarity' || edge.source === 'ai_similarity')) return false;
  if (graph.edges.some((e) => e.id === edge.id)) return false;
  graph.edges.push(edge);
  graph.outgoing.set(edge.fromNodeId, [...(graph.outgoing.get(edge.fromNodeId) ?? []), edge]);
  graph.incoming.set(edge.toNodeId, [...(graph.incoming.get(edge.toNodeId) ?? []), edge]);
  return true;
}

export function buildProductKnowledgeGraph(input: KnowledgeGraphBuildInput): ProductKnowledgeGraph {
  const tenantId = input.tenantId ?? 'default';
  const nowIso = input.nowIso ?? new Date().toISOString();
  const graph: ProductKnowledgeGraph = { tenantId, nodes: new Map(), edges: [], outgoing: new Map(), incoming: new Map() };
  const upsert = (nodeType: AisrpGraphNodeType, entityId: string, label: string, properties: Record<string, string | number | boolean> = {}): string => {
    const id = makeGraphNodeId(nodeType, entityId);
    if (!graph.nodes.has(id)) graph.nodes.set(id, { id, tenantId, nodeType, entityId, label, properties, createdAt: nowIso });
    return id;
  };
  const link = (fromNodeId: string, relationType: AisrpGraphRelationType, toNodeId: string, source: string, confidence: number, verificationStatus: VerificationStatus): void => {
    addGraphEdgeSafe(graph, { id: `edge:${fromNodeId}->${relationType}->${toNodeId}`, tenantId, fromNodeId, relationType, toNodeId, source, confidence, verificationStatus, createdAt: nowIso });
  };
  const linkBi = (a: string, rel: AisrpGraphRelationType, b: string, src: string, conf: number, status: VerificationStatus): void => {
    link(a, rel, b, src, conf, status); link(b, rel, a, src, conf, status);
  };
  const attrByProduct = new Map<string, Record<string, string>>();
  for (const p of input.products) {
    const pNode = upsert('Product', p.id, p.productName, { productCode: p.productCode });
    if (p.category) link(pNode, 'BELONGS_TO_CATEGORY', upsert('Category', p.category.toLowerCase(), p.category), 'catalog', 1, 'verified');
    if (p.manufacturer) link(pNode, 'HAS_BRAND', upsert('Brand', p.manufacturer.toLowerCase(), p.manufacturer), 'catalog', 1, 'verified');
    if (p.defaultLocationId) link(pNode, 'STORED_AT', upsert('Location', p.defaultLocationId, p.defaultLocationId), 'catalog', 1, 'verified');
    const parsed = extractAttributesRecord(parseTechnicalQueryAttributes(`${p.productName} ${p.specs ?? ''} ${p.description ?? ''}`));
    attrByProduct.set(p.id, parsed);
    for (const [k, v] of Object.entries(parsed)) link(pNode, 'HAS_ATTRIBUTE', upsert('Attribute', `${k}=${v}`, `${k}:${v}`, { key: k, value: v }), 'attribute_parser', 0.9, 'verified');
  }
  for (const r of input.identifiers ?? []) {
    const pNode = makeGraphNodeId('Product', r.productId);
    if (r.isActive && r.tenantId === tenantId && graph.nodes.has(pNode)) link(pNode, 'HAS_IDENTIFIER', upsert('Identifier', `${r.scheme}:${r.canonicalValue}`, r.canonicalValue, { scheme: r.scheme }), r.source, 1, r.verificationStatus);
  }
  for (const w of input.warehouses ?? []) {
    const pNode = makeGraphNodeId('Product', w.productId);
    if (!graph.nodes.has(pNode)) continue;
    link(pNode, 'STORED_AT', upsert('Warehouse', w.warehouseId, w.warehouseId), 'warehouse_sync', 1, 'verified');
    if (w.locationId) link(pNode, 'STORED_AT', upsert('Location', w.locationId, w.locationId), 'warehouse_sync', 1, 'verified');
  }
  for (const b of input.batches ?? []) {
    const pNode = makeGraphNodeId('Product', b.productId);
    if (!graph.nodes.has(pNode)) continue;
    link(pNode, 'ASSOCIATED_WITH_BATCH', upsert('Batch', b.batchNumber, b.batchNumber), 'batch_sync', 1, 'verified');
    if (b.serialNumber) link(pNode, 'ASSOCIATED_WITH_BATCH', upsert('Serial', b.serialNumber, b.serialNumber), 'serial_sync', 1, 'verified');
  }
  for (let i = 0; i < input.products.length; i++) {
    for (let j = i + 1; j < input.products.length; j++) {
      const [a, b] = [input.products[i], input.products[j]];
      const [aNode, bNode] = [makeGraphNodeId('Product', a.id), makeGraphNodeId('Product', b.id)];
      if (a.variantOfId && a.variantOfId === b.variantOfId) linkBi(aNode, 'SAME_PRODUCT_FAMILY_AS', bNode, 'catalog', 1, 'verified');
      const attrsB = attrByProduct.get(b.id) ?? {};
      const shared = Object.entries(attrByProduct.get(a.id) ?? {}).filter(([k, v]) => attrsB[k] === v).length;
      if (shared >= 2) linkBi(aNode, 'SIMILAR_TO', bNode, 'inferred_similarity', Math.min(0.85, 0.4 + shared * 0.12), 'pending');
    }
  }
  for (const sub of input.explicitSubstitutes ?? []) {
    const [fromNode, toNode] = [makeGraphNodeId('Product', sub.fromProductId), makeGraphNodeId('Product', sub.toProductId)];
    if (graph.nodes.has(fromNode) && graph.nodes.has(toNode)) link(fromNode, 'SUBSTITUTE_FOR', toNode, sub.source ?? 'engineering_override', 1.0, sub.verificationStatus ?? 'verified');
  }
  return graph;
}

export function traverseProductRelations(
  graph: ProductKnowledgeGraph, startNodeId: string, options: GraphTraversalOptions = {}
): GraphTraversalResult {
  const maxDepth = Math.max(0, options.maxDepth ?? 2);
  const allowed = options.allowedRelations ? new Set(options.allowedRelations) : null;
  const direction = options.direction ?? 'outgoing';
  const depthByNodeId: Record<string, number> = {};
  const visitedNodes: AisrpGraphNode[] = [];
  const traversedEdges: AisrpGraphEdge[] = [];
  const seenEdges = new Set<string>();
  const startNode = graph.nodes.get(startNodeId);
  if (!startNode) return { rootNodeId: startNodeId, visitedNodes, traversedEdges, depthByNodeId };
  depthByNodeId[startNodeId] = 0;
  visitedNodes.push(startNode);
  const queue: Array<{ nodeId: string; depth: number }> = [{ nodeId: startNodeId, depth: 0 }];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.depth >= maxDepth) continue;
    const edges = [...(direction !== 'incoming' ? (graph.outgoing.get(cur.nodeId) ?? []) : []), ...(direction !== 'outgoing' ? (graph.incoming.get(cur.nodeId) ?? []) : [])];
    for (const edge of edges) {
      if ((allowed && !allowed.has(edge.relationType)) || (options.verifiedOnly && edge.verificationStatus !== 'verified')) continue;
      const nextId = edge.fromNodeId === cur.nodeId ? edge.toNodeId : edge.fromNodeId;
      if (!seenEdges.has(edge.id)) { seenEdges.add(edge.id); traversedEdges.push(edge); }
      if (depthByNodeId[nextId] === undefined) {
        depthByNodeId[nextId] = cur.depth + 1;
        const nextNode = graph.nodes.get(nextId);
        if (nextNode) visitedNodes.push(nextNode);
        queue.push({ nodeId: nextId, depth: cur.depth + 1 });
      }
    }
  }
  return { rootNodeId: startNodeId, visitedNodes, traversedEdges, depthByNodeId };
}

export function getRelatedProductContext(
  graph: ProductKnowledgeGraph, productId: string
): { relatedProductIds: string[]; relations: string[]; hasVerifiedSubstitute: boolean } {
  const traversal = traverseProductRelations(graph, makeGraphNodeId('Product', productId), { maxDepth: 1, allowedRelations: ['SAME_PRODUCT_FAMILY_AS', 'SUBSTITUTE_FOR', 'SIMILAR_TO'] });
  const relatedProductIds: string[] = [];
  const relations: string[] = [];
  let hasVerifiedSubstitute = false;
  for (const edge of traversal.traversedEdges) {
    const target = graph.nodes.get(edge.toNodeId);
    if (target?.nodeType !== 'Product' || target.entityId === productId) continue;
    relatedProductIds.push(target.entityId);
    relations.push(`${edge.relationType}:${target.entityId}:${edge.verificationStatus}`);
    if (edge.relationType === 'SUBSTITUTE_FOR' && edge.verificationStatus === 'verified') hasVerifiedSubstitute = true;
  }
  return { relatedProductIds, relations, hasVerifiedSubstitute };
}
