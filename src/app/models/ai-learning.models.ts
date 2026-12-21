import type { LearnedRuleStatus, ReportTemplateId } from './ai-governance.models';

export interface StructuredReportDataset {
  id?: string;
  templateId?: ReportTemplateId;
  title: string;
  generatedAt?: string;
  summary?: string;
  kpis?: Array<{ label: string; value: string; [key: string]: any }>;
  headers?: string[];
  columns?: string[];
  rows?: (string | number)[][];
  [key: string]: any;
}

export interface GeneratedReportRecord {
  id: string;
  templateId: ReportTemplateId;
  title?: string;
  format?: string;
  fileName?: string;
  rowCount?: number;
  createdAt?: string;
  generatedAt?: string;
  citations?: any;
  dataset?: StructuredReportDataset;
  markdown?: string;
  [key: string]: any;
}

export interface AiMemoryRecord {
  id: string;
  scope?: string;
  key?: string;
  value?: string;
  confidence?: number;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface AiFeedbackLogRecord {
  id: string;
  messageId?: string;
  rating?: 'positive' | 'negative' | number | string;
  comment?: string;
  createdAt?: string;
  [key: string]: any;
}

export interface AiLearnedRuleRecord {
  id: string;
  title?: string;
  pattern?: string;
  action?: string;
  status: LearnedRuleStatus;
  confidence?: number;
  createdAt?: string;
  [key: string]: any;
}

export interface AiModelVersionRecord {
  id: string;
  version?: string;
  versionTag?: string;
  provider?: string;
  modelName?: string;
  quantization?: string;
  status?: string;
  isCurrent?: boolean;
  active?: boolean;
  notes?: string;
  createdAt?: string;
  metrics?: Record<string, number>;
  [key: string]: any;
}

export interface EvalCaseResult {
  id: string;
  prompt?: string;
  passed: boolean;
  score?: number;
  expected?: string;
  actual?: string;
  latencyMs?: number;
  [key: string]: any;
}

export interface AiEvaluationRunRecord {
  id: string;
  runAt?: string;
  modelName?: string;
  passRate?: number;
  avgScore?: number;
  cases?: EvalCaseResult[];
  [key: string]: any;
}
