import type { PiAuditFlagType } from './product-intelligence.models';

export interface PiModelEntry {
  id: string;
  name: string;
  version: string;
  status?: string;
  metrics?: Record<string, number>;
  [key: string]: any;
}

export interface PiScenarioCheck {
  id?: string;
  name?: string;
  scenarioCode?: string;
  title?: string;
  passed: boolean;
  summary?: string;
  details?: any;
  detail?: string;
  [key: string]: any;
}

export interface PiEvaluationReport {
  id?: string;
  evaluatedAt?: string;
  accuracy?: number;
  macroF1?: number;
  totalCases?: number;
  scenarios?: PiScenarioCheck[];
  [key: string]: any;
}

export interface PiPortCsvRowInput {
  code?: string;
  name?: string;
  category?: string;
  [key: string]: any;
}

export interface PiPortAuditFlag {
  type?: PiAuditFlagType;
  flagType?: PiAuditFlagType;
  label?: string;
  stockCode?: any;
  productName?: any;
  assignedPath?: string;
  note?: any;
  severity?: string;
  message?: string;
  [key: string]: any;
}

export interface PiPortClassification {
  stockId?: any;
  stockCode?: any;
  code?: string;
  productName?: any;
  name?: string;
  anaDepoQty?: any;
  anaGrup?: string;
  kategori?: string;
  altKategori?: string;
  variantNote?: string;
  confidenceBand?: string;
  reviewNote?: string;
  mainCategory?: string;
  subCategory?: string;
  confidence?: number;
  flags?: PiPortAuditFlag[];
  [key: string]: any;
}

export interface PiPortSummaryRow {
  anaGrup?: string;
  kategori?: string;
  altKategoriSummary?: string;
  itemCount?: number;
  stockedCount?: number;
  negativeCount?: number;
  category?: string;
  count?: number;
  ratio?: number;
  [key: string]: any;
}

export interface PiPortDeepBreakdownRow {
  anaGrup?: string;
  kategori?: string;
  altKategori?: string;
  itemCount?: number;
  sampleProduct?: string;
  mainCategory?: string;
  subCategory?: string;
  count?: number;
  examples?: string[];
  [key: string]: any;
}
