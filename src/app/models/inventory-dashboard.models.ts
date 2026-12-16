export type InventorySubView =
  | 'overview'
  | 'products'
  | 'stock'
  | 'warehouses'
  | 'movements'
  | 'receipts'
  | 'settings';

export type InventoryEventType =
  | 'ProductCreated'
  | 'ProductUpdated'
  | 'StockReceived'
  | 'StockIssued'
  | 'StockAdjusted'
  | 'StockTransferred'
  | 'StockReserved'
  | 'PurchaseCreated'
  | 'PurchaseUpdated'
  | 'SupplierQuotationAdded'
  | 'StockThresholdReached'
  | 'InventoryReconciled';

export interface InventoryDomainEvent {
  id: string;
  type: InventoryEventType;
  producer: string;
  timestamp: string;
  entityId: string;
  entityCode?: string;
  summary: string;
  actor: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  payload?: Record<string, string | number | boolean | null>;
  inventoryScopeId?: string;
}

export type DashboardWidgetId =
  | 'overview_kpis'
  | 'stock_health'
  | 'critical_stock'
  | 'warehouse_overview'
  | 'incoming_orders'
  | 'purchase_requirements'
  | 'movement_timeline'
  | 'recent_activities'
  | 'supplier_overview'
  | 'inventory_value'
  | 'price_trends'
  | 'intelligence_alerts';

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  title: string;
  visible: boolean;
  order: number;
  span: 'full' | 'half' | 'third';
}

export type DuplicateScanPolicy = 'ignore' | 'warn' | 'confirm';

export interface InventorySettings {
  id: string;
  allowNegativeStock: boolean;
  allowBulkStockDelete?: boolean;
  defaultSafetyStock: number;
  lowStockWarningRatio: number; // e.g. 1.25 => warn when <= 125% of safetyStock
  warehouseCapacityWarningPct: number; // e.g. 85%
  barcodePrefix: string; // InvenTree short prefix default 'INV-'
  defaultActor: string;
  duplicateWindowMs?: number; // Default 1500ms, range 0..10000
  duplicatePolicy?: DuplicateScanPolicy; // Default 'ignore'
  /** Persistent active inventory scope ID for clean camera-based cutover. */
  activeInventoryScopeId?: string;
  dashboardWidgets: DashboardWidgetConfig[];
}

export type IntelligenceCategory = 'stock' | 'purchasing' | 'operational';
export type IntelligenceSeverity = 'critical' | 'warning' | 'info';

export interface IntelligenceInsight {
  id: string;
  category: IntelligenceCategory;
  severity: IntelligenceSeverity;
  title: string;
  explanation: string;
  basisLabel: 'Doğrulanmış Veri' | 'Kural Tabanlı Tahmin';
  metricText: string;
  targetView: InventorySubView;
  entityCode?: string;
  recommendedQty?: number;
}

export type BarcodeEntityType = 'PA' | 'SL' | 'SI' | 'SP' | 'PO';

export interface InventoryBarcodePayload {
  raw: string;
  format: 'short' | 'json' | 'external';
  entityType: BarcodeEntityType | 'UNKNOWN';
  entityId: string;
  label?: string;
}

export interface InventoryIntelligenceExtensionPoint {
  readonly id: string;
  readonly name: string;
  readonly kind: 'rule_engine' | 'ai_advisor_hook' | 'barcode_parser_hook';
  readonly active: boolean;
  readonly description: string;
}
