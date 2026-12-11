export type DataDomainOwner =
  | 'inventory'
  | 'cari'
  | 'orders'
  | 'purchasing'
  | 'fason'
  | 'workspace'
  | 'outbox';

export type ProjectionTarget = 'ai-postgres' | 'ladybug-graph' | 'rag-optional';

export interface EntityOwnershipContract {
  readonly collection: string;
  readonly ownerModule: DataDomainOwner;
  readonly coreSqlTables: readonly string[];
  readonly sourceOfTruth: 'core';
  readonly projections: readonly ProjectionTarget[];
  readonly appendOnly: boolean;
}

export const DATA_OWNERSHIP_REGISTRY: readonly EntityOwnershipContract[] = [
  { collection: 'cariler', ownerModule: 'cari', coreSqlTables: ['business_partners', 'suppliers', 'customers', 'current_accounts'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'cariHareketleri', ownerModule: 'cari', coreSqlTables: ['account_transactions', 'invoices', 'payments'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: true },
  { collection: 'mutabakatlar', ownerModule: 'cari', coreSqlTables: ['account_periods'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'cariFasonFiyatlar', ownerModule: 'fason', coreSqlTables: ['subcontract_costs'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'stoklar', ownerModule: 'inventory', coreSqlTables: ['products'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'stokHareketleri', ownerModule: 'inventory', coreSqlTables: ['stock_movements'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: true },
  { collection: 'stokSayimRaporlar', ownerModule: 'inventory', coreSqlTables: ['stock_movements'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: true },
  { collection: 'siparisler', ownerModule: 'orders', coreSqlTables: ['purchase_orders', 'purchase_order_lines', 'goods_receipts'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'plannedOrders', ownerModule: 'purchasing', coreSqlTables: ['purchase_requests', 'purchase_request_lines'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'talepler', ownerModule: 'purchasing', coreSqlTables: ['purchase_requests'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'fasonIsler', ownerModule: 'fason', coreSqlTables: ['subcontractors', 'subcontract_orders', 'subcontract_materials'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'jobShipments', ownerModule: 'fason', coreSqlTables: ['subcontract_shipments', 'subcontract_receipts'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'sablonlar', ownerModule: 'orders', coreSqlTables: ['notifications'], sourceOfTruth: 'core', projections: [], appendOnly: false },
  { collection: 'notebooks', ownerModule: 'workspace', coreSqlTables: [], sourceOfTruth: 'core', projections: ['rag-optional'], appendOnly: false },
  { collection: 'notes', ownerModule: 'workspace', coreSqlTables: [], sourceOfTruth: 'core', projections: ['rag-optional'], appendOnly: false },
  { collection: 'todos', ownerModule: 'workspace', coreSqlTables: ['reminders'], sourceOfTruth: 'core', projections: [], appendOnly: false },
  { collection: 'events', ownerModule: 'workspace', coreSqlTables: ['reminders'], sourceOfTruth: 'core', projections: [], appendOnly: false },
  { collection: 'reminders', ownerModule: 'workspace', coreSqlTables: ['reminders'], sourceOfTruth: 'core', projections: [], appendOnly: false },
  { collection: 'bookmarks', ownerModule: 'workspace', coreSqlTables: [], sourceOfTruth: 'core', projections: [], appendOnly: false },
  { collection: 'partCategories', ownerModule: 'inventory', coreSqlTables: ['product_categories'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'warehouses', ownerModule: 'inventory', coreSqlTables: ['warehouses'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'stockLocations', ownerModule: 'inventory', coreSqlTables: ['warehouse_locations'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'stockItems', ownerModule: 'inventory', coreSqlTables: ['stock_items', 'stock_reservations'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'supplierParts', ownerModule: 'inventory', coreSqlTables: ['supplier_quotes'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'purchaseQuotations', ownerModule: 'inventory', coreSqlTables: ['supplier_quotes', 'supplier_quote_lines'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'inventoryLedger', ownerModule: 'inventory', coreSqlTables: ['stock_movements'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: true },
  { collection: 'inventoryEvents', ownerModule: 'inventory', coreSqlTables: [], sourceOfTruth: 'core', projections: ['ai-postgres'], appendOnly: true },
  { collection: 'inventorySettings', ownerModule: 'inventory', coreSqlTables: [], sourceOfTruth: 'core', projections: [], appendOnly: false },
  { collection: 'stockReceipts', ownerModule: 'inventory', coreSqlTables: ['stock_receipts', 'stock_movements'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: false },
  { collection: 'inventoryCounters', ownerModule: 'inventory', coreSqlTables: ['inventory_counters'], sourceOfTruth: 'core', projections: [], appendOnly: false },
  { collection: 'integrationOutbox', ownerModule: 'outbox', coreSqlTables: ['integration_outbox'], sourceOfTruth: 'core', projections: ['ai-postgres', 'ladybug-graph'], appendOnly: true }
] as const;

export function getOwnershipContract(collectionName: string): EntityOwnershipContract | undefined {
  return DATA_OWNERSHIP_REGISTRY.find(entry => entry.collection === collectionName);
}
