import type { BarcodeEntityType } from './inventory.models';

export interface InventoryCounter {
  id: string;
  ownerId?: string;
  year: number;
  lastSeq: number;
  updatedAt: string;
}

export interface InventoryBarcodePayload {
  raw: string;
  format?: string;
  entityType: BarcodeEntityType;
  entityId?: string;
  code?: string;
  valid?: boolean;
  [key: string]: any;
}

export interface BarcodeValidationResult {
  valid: boolean;
  normalized?: string;
  entityType?: BarcodeEntityType;
  error?: string;
  [key: string]: any;
}

export interface StockCoverageForecastRow {
  partId?: string;
  productCode: string;
  productName: string;
  onHand?: number;
  availableQty?: number;
  safetyStock?: number;
  dailyUsage?: number;
  avgDailyConsumption?: number;
  daysOfCoverage?: number;
  coverageDays?: number;
  reorderPoint?: number;
  suggestedReorderQty?: number;
  recommendedOrderQty?: number;
  riskLevel?: string;
  [key: string]: any;
}

export interface IntelligenceInsight {
  id: string;
  title: string;
  summary?: string;
  detail?: string;
  severity: 'info' | 'warning' | 'critical' | 'success' | string;
  category?: string;
  actionLabel?: string;
  [key: string]: any;
}

export interface AnalyticsDashboardSummary {
  totalSkuCount?: number;
  totalStockValue?: number;
  criticalCount?: number;
  insights?: IntelligenceInsight[];
  forecastRows?: StockCoverageForecastRow[];
  [key: string]: any;
}

export interface InventoryIntelligenceExtensionPoint {
  id: string;
  name: string;
  description?: string;
  status?: string;
  [key: string]: any;
}
