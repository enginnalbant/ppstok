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
  name: string;
  sourceId: string;
  sourceSystem: 'CORE_FIRESTORE' | 'CORE_POSTGRES' | string;
  sourceVersion?: number;
  lastSyncedAt?: string;
  metadata?: Record<string, any>;
  [key: string]: any;
}

export interface GraphEdge {
  id: string;
  type: GraphRelationshipType;
  source: string;
  target: string;
  from?: string;
  to?: string;
  eventId?: string;
  weight?: number;
  metadata?: Record<string, any>;
  [key: string]: any;
}

export interface BusinessKnowledgeGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  builtAt?: string;
  [key: string]: any;
}

export interface PositionedGraphNode extends GraphNode {
  x: number;
  y: number;
}

export interface GraphNodeNeighborhood {
  center: GraphNode;
  neighbors: GraphNode[];
  edges: GraphEdge[];
  cypherPreview: string;
  [key: string]: any;
}
