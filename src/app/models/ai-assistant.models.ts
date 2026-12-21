export type AiRuntimeProviderId = 'local_bi' | 'ollama' | 'llama_cpp' | 'vllm' | 'openai_compatible';

export interface AiProviderPreset {
  id: AiRuntimeProviderId;
  label: string;
  license: string;
  description: string;
  defaultModel: string;
  defaultApiUrl: string;
}

export const AI_PROVIDER_PRESETS: readonly AiProviderPreset[] = [
  {
    id: 'local_bi',
    label: 'Yerel BI Motoru',
    license: 'Dahili · Çevrimdışı',
    description: 'Tarayıcı içinde canlı ERP verileriyle deterministik analiz ve aksiyon taslağı üretir.',
    defaultModel: 'deterministic-bi-v2',
    defaultApiUrl: ''
  },
  {
    id: 'ollama',
    label: 'Ollama',
    license: 'MIT · Yerel LLM',
    description: 'Qwen, Llama ve Mistral modellerini yerel GPU/CPU üzerinde çalıştırır.',
    defaultModel: 'qwen2.5:7b-instruct',
    defaultApiUrl: 'http://localhost:8001'
  },
  {
    id: 'llama_cpp',
    label: 'llama.cpp Server',
    license: 'MIT · GGUF',
    description: 'Hafif C++ sunucusu ile yüksek verimli GGUF model çıkarımı sağlar.',
    defaultModel: 'qwen2.5-7b-instruct-q4_k_m.gguf',
    defaultApiUrl: 'http://localhost:8001'
  },
  {
    id: 'vllm',
    label: 'vLLM',
    license: 'Apache 2.0 · Üretim',
    description: 'Yüksek eşzamanlılık ve PagedAttention destekli kurumsal çıkarım motoru.',
    defaultModel: 'Qwen/Qwen2.5-7B-Instruct',
    defaultApiUrl: 'http://localhost:8001'
  },
  {
    id: 'openai_compatible',
    label: 'OpenAI-Compatible',
    license: 'Standart REST',
    description: 'LM Studio, LocalAI veya herhangi bir OpenAI uyumlu yerel uç nokta.',
    defaultModel: 'local-model',
    defaultApiUrl: 'http://localhost:8001'
  }
] as const;

export interface AiRuntimeConfig {
  provider: AiRuntimeProviderId;
  serviceBaseUrl: string;
  modelName: string;
  autoFallbackToLocalBi: boolean;
  temperature?: number;
  [key: string]: any;
}

export interface AiChatAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  excerpt: string;
  [key: string]: any;
}

export interface AiKpiItem {
  label: string;
  value: string;
  tone?: string;
  sublabel?: string;
  [key: string]: any;
}

export interface AiTablePayload {
  title?: string;
  headers?: string[];
  columns?: string[];
  numericCols?: number[];
  rows: (string | number)[][];
  [key: string]: any;
}

export interface AiChartPayload {
  title?: string;
  type: 'bar' | 'line' | 'doughnut' | 'pie';
  labels: string[];
  datasetLabel?: string;
  values?: number[];
  colors?: string[];
  datasets?: Array<{ label: string; data: number[]; backgroundColor?: string | string[]; borderColor?: string; [key: string]: any }>;
  [key: string]: any;
}

export interface AiApprovalAction {
  id?: string;
  actionType: string;
  title: string;
  summary?: string;
  payload: Record<string, any>;
  status?: string;
  [key: string]: any;
}

export interface AiExecutionStep {
  id?: string;
  index?: number;
  toolName?: string;
  label: string;
  status: 'pending' | 'running' | 'done' | 'error' | string;
  detail?: string;
  durationMs?: number;
  [key: string]: any;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp?: string;
  createdAt?: string;
  providerUsed?: AiRuntimeProviderId;
  modelUsed?: string;
  attachments?: AiChatAttachment[];
  kpis?: AiKpiItem[];
  table?: AiTablePayload;
  chart?: AiChartPayload;
  approval?: AiApprovalAction;
  steps?: AiExecutionStep[];
  citations?: string[];
  [key: string]: any;
}

export interface AiConversationSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AiChatMessage[];
  [key: string]: any;
}
