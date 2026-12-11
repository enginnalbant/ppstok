export type ReportTemplateId =
  | 'executive_summary'
  | 'critical_stock_forecast'
  | 'supplier_spend_cari'
  | 'fason_operations';

export interface StockCoverageForecastRow {
  productCode: string;
  productName: string;
  availableQty: number;
  safetyStock: number;
  avgDailyConsumption: number;
  coverageDays: number;
  reorderPoint: number;
  recommendedOrderQty: number;
  riskLevel: 'KRİTİK' | 'DÜŞÜK' | 'NORMAL';
}

export interface AnalyticsDashboardSummary {
  generatedAt: string;
  stock: {
    skuCount: number;
    totalQty: number;
    criticalCount: number;
    totalNetShortage: number;
    avgCoverageDays: number;
  };
  procurement: {
    openOrderCount: number;
    delayedOrderCount: number;
    totalOrderAmountTry: number;
    topSuppliers: { name: string; totalTry: number }[];
  };
  cari: {
    accountCount: number;
    totalDebtTry: number;
    totalCreditTry: number;
    netBalanceTry: number;
  };
  fason: {
    activeCount: number;
    delayedCount: number;
    remainingAtSubcontractorQty: number;
  };
  stockForecasts: StockCoverageForecastRow[];
}

export interface StructuredReportDataset {
  templateId: ReportTemplateId;
  title: string;
  subtitle: string;
  generatedAt: string;
  kpis: { label: string; value: string }[];
  columns: string[];
  rows: (string | number)[][];
  citations: string[];
}

export interface GeneratedReportRecord {
  id: string;
  templateId: ReportTemplateId;
  format: 'PDF' | 'EXCEL';
  fileName: string;
  rowCount: number;
  generatedAt: string;
  citations: string[];
}

export type AiMemoryLayer = 'SHORT_TERM' | 'LONG_TERM' | 'BUSINESS' | 'BEHAVIORAL';
export type LearnedRuleStatus = 'CANDIDATE' | 'APPROVED' | 'REVOKED';

export interface AiMemoryRecord {
  id: string;
  layer: AiMemoryLayer;
  category: string;
  summary: string;
  isVerified: boolean;
  createdAt: string;
}

export interface AiFeedbackLogRecord {
  id: string;
  messageId: string;
  promptText: string;
  responseExcerpt: string;
  decision: 'ACCEPTED' | 'CORRECTED' | 'REJECTED';
  reason?: string;
  createdAt: string;
}

export interface AiLearnedRuleRecord {
  id: string;
  ruleCode: string;
  domain: 'STOCK' | 'PROCUREMENT' | 'CARI' | 'FASON' | 'GENERAL';
  ruleText: string;
  evidenceCount: number;
  confidenceScore: number;
  status: LearnedRuleStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface AiModelVersionRecord {
  id: string;
  modelName: string;
  versionTag: string;
  provider: string;
  quantization: string;
  status: 'ACTIVE' | 'CANDIDATE' | 'ARCHIVED';
  isCurrent: boolean;
  notes: string;
}

export interface EvalCaseResult {
  id: string;
  category: string;
  prompt: string;
  expectedTool: string;
  actualTool: string;
  passed: boolean;
  turkishOk: boolean;
}

export interface AiEvaluationRunRecord {
  id: string;
  modelVersionId: string;
  modelLabel: string;
  totalCases: number;
  passedCases: number;
  accuracyScore: number;
  toolAccuracy: number;
  turkishQuality: number;
  meetsGate: boolean;
  results: EvalCaseResult[];
  completedAt: string;
}
