import type {
  BusinessKnowledgeGraph,
  GraphNode,
  GraphNodeLabel,
  GraphNodeNeighborhood,
  PositionedGraphNode
} from '../../../models';

const COLUMN_BY_LABEL: Record<GraphNodeLabel, number> = {
  Supplier: 0,
  Customer: 0,
  CurrentAccount: 0,
  Product: 1,
  Warehouse: 1,
  StockMovement: 1,
  PurchaseRequest: 2,
  SupplierQuote: 2,
  PurchaseOrder: 2,
  Invoice: 2,
  Payment: 2,
  Subcontractor: 3,
  SubcontractOrder: 3,
  WorkOrder: 3,
  Document: 3
};

export function findNodeNeighborhood(
  graph: BusinessKnowledgeGraph,
  nodeId: string
): GraphNodeNeighborhood | null {
  const center = graph.nodes.find(n => n.id === nodeId);
  if (!center) return null;
  const edges = graph.edges.filter(e => e.source === nodeId || e.target === nodeId);
  const ids = new Set(edges.map(e => (e.source === nodeId ? e.target : e.source)));
  const neighbors = graph.nodes.filter(n => ids.has(n.id));
  const cypherPreview = `MATCH (n:${center.label} {id: "${center.id}", source_id: "${center.sourceId}"})-[r]-(m) RETURN n, type(r), m LIMIT 50;`;
  return { center, neighbors, edges, cypherPreview };
}

export function computeGraphLayout(
  nodes: GraphNode[],
  width = 860,
  height = 420
): PositionedGraphNode[] {
  const cols: GraphNode[][] = [[], [], [], []];
  for (const n of nodes) cols[COLUMN_BY_LABEL[n.label] ?? 1].push(n);
  const colXs = [110, 330, 560, 760].map(x => Math.round((x / 860) * width));
  const positioned: PositionedGraphNode[] = [];
  cols.forEach((group, colIdx) => {
    const step = (height - 64) / Math.max(group.length, 1);
    group.forEach((node, rowIdx) => {
      positioned.push({
        ...node,
        column: colIdx,
        x: colXs[colIdx],
        y: Math.round(40 + step * rowIdx + step / 2)
      });
    });
  });
  return positioned;
}
