export type AiRuntimeProviderId =
  | 'local_bi'
  | 'ollama'
  | 'llama_cpp'
  | 'vllm'
  | 'openai_compatible';

export interface AiProviderPreset {
  readonly id: AiRuntimeProviderId;
  readonly label: string;
  readonly license: string;
  readonly defaultApiUrl: string;
  readonly defaultModel: string;
  readonly description: string;
}

export const AI_PROVIDER_PRESETS: readonly AiProviderPreset[] = [
  {
    id: 'local_bi',
    label: 'Yerel BI Motoru (Canlı Veri)',
    license: 'Dahili / Çevrimdışı',
    defaultApiUrl: '',
    defaultModel: 'deterministic-bi-v1',
    description: 'Harici LLM gerektirmeden canlı stok, cari, sipariş ve fason verilerini deterministik analiz eder.'
  },
  {
    id: 'ollama',
    label: 'Ollama + PydanticAI',
    license: 'MIT + Apache-2.0',
    defaultApiUrl: 'http://localhost:8010',
    defaultModel: 'qwen3.5:4b',
    description: 'Windows 11 / WSL2 üzerinde en kolay yerel model çalıştırıcısı (Qwen3.5 4B / 9B).'
  },
  {
    id: 'llama_cpp',
    label: 'llama.cpp Server + PydanticAI',
    license: 'MIT',
    defaultApiUrl: 'http://localhost:8010',
    defaultModel: 'qwen3.5-4b-q4_k_m.gguf',
    description: 'Düşük bellek tüketimi ve GGUF grammar/tool-calling kontrolü sunan açık kaynak motor.'
  },
  {
    id: 'vllm',
    label: 'vLLM + PydanticAI',
    license: 'Apache-2.0',
    defaultApiUrl: 'http://localhost:8010',
    defaultModel: 'Qwen/Qwen3.5-4B-Instruct',
    description: 'GPU destekli yüksek hızlı üretim motoru (PagedAttention & native tool calling).'
  },
  {
    id: 'openai_compatible',
    label: 'OpenAI-Uyumlu Yerel Sunucu',
    license: 'Açık Standart',
    defaultApiUrl: 'http://localhost:8010',
    defaultModel: 'qwen2.5:7b-instruct',
    description: 'LM Studio, LocalAI veya herhangi bir OpenAI-uyumlu yerel HTTP uç noktası.'
  }
] as const;

export interface AiRuntimeConfig {
  provider: AiRuntimeProviderId;
  serviceBaseUrl: string;
  modelName: string;
  temperature: number;
  numCtx: number;
  autoFallbackToLocalBi: boolean;
}

export interface AiExecutionStep {
  index: number;
  label: string;
  toolName: string;
  status: 'running' | 'done' | 'error';
  durationMs?: number;
}

export interface AiKpiItem {
  label: string;
  value: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'danger';
}

export interface AiTablePayload {
  title: string;
  columns: string[];
  rows: (string | number)[][];
  numericCols?: number[];
}

export interface AiChartPayload {
  title: string;
  type: 'bar' | 'doughnut' | 'line';
  labels: string[];
  datasetLabel: string;
  values: number[];
  colors?: string[];
}

export interface AiApprovalAction {
  id: string;
  actionType: 'CREATE_PURCHASE_REQUEST' | 'APPROVE_STOCK_REORDER' | 'CREATE_PAYMENT_REMINDER';
  title: string;
  description: string;
  targetEntityId: string;
  payload: Record<string, unknown>;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  decidedAt?: string;
}

export interface AiMessageFeedback {
  decision: 'ACCEPTED' | 'CORRECTED' | 'REJECTED';
  reason?: string;
  recordedAt: string;
}

export interface AiChatAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  excerpt: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  providerUsed: AiRuntimeProviderId;
  modelUsed: string;
  steps?: AiExecutionStep[];
  kpis?: AiKpiItem[];
  table?: AiTablePayload;
  chart?: AiChartPayload;
  approval?: AiApprovalAction;
  citations?: string[];
  attachments?: AiChatAttachment[];
  feedback?: AiMessageFeedback;
}

export interface AiConversationSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AiChatMessage[];
}
