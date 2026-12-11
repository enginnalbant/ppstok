export const GRAPH_NODE_LABELS = [
  'Product',
  'Supplier',
  'Customer',
  'Warehouse',
  'StockMovement',
  'PurchaseRequest',
  'SupplierQuote',
  'PurchaseOrder',
  'Subcontractor',
  'SubcontractOrder',
  'WorkOrder',
  'Invoice',
  'Payment',
  'CurrentAccount',
  'Document'
] as const;

export type GraphNodeLabel = (typeof GRAPH_NODE_LABELS)[number];

export const GRAPH_RELATIONSHIP_TYPES = [
  'SUPPLIES',
  'QUOTED_FOR',
  'REQUESTED_AS',
  'ORDERED_AS',
  'DELIVERED_AS',
  'STORED_AT',
  'MOVED_FROM',
  'MOVED_TO',
  'CONSUMED_BY',
  'OUTSOURCED_TO',
  'PROCESSED_BY',
  'RETURNED_FROM',
  'INVOICED_BY',
  'PAID_BY',
  'BELONGS_TO'
] as const;

export type GraphRelationshipType = (typeof GRAPH_RELATIONSHIP_TYPES)[number];

export interface GraphNode {
  id: string;
  label: GraphNodeLabel;
  sourceId: string;
  sourceSystem: 'CORE_FIRESTORE' | 'CORE_POSTGRES';
  name: string;
  subtitle?: string;
  riskTone?: 'normal' | 'warning' | 'danger';
  sourceVersion: number;
  lastSyncedAt: string;
  metadata: Record<string, string | number | boolean>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: GraphRelationshipType;
  weight?: number;
  eventId?: string;
}

export interface PositionedGraphNode extends GraphNode {
  x: number;
  y: number;
  column: number;
}

export interface BusinessKnowledgeGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  builtAt: string;
  countsByLabel: Partial<Record<GraphNodeLabel, number>>;
}

export interface GraphNodeNeighborhood {
  center: GraphNode;
  neighbors: GraphNode[];
  edges: GraphEdge[];
  cypherPreview: string;
}

export interface OutboxQueueStats {
  total: number;
  pending: number;
  processing: number;
  published: number;
  failed: number;
  deadLetter: number;
}

export interface OutboxProcessorLogEntry {
  id: string;
  eventId: string;
  eventType: string;
  outcome: 'PUBLISHED' | 'DUPLICATE_SKIPPED' | 'FAILED' | 'DEAD_LETTER' | 'REBUILT';
  target: 'LOCAL_GRAPH' | 'LADYBUG_API';
  detail: string;
  timestamp: string;
}
