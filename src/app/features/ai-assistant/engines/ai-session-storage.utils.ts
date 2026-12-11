import type { AiChatAttachment, AiConversationSession, AiRuntimeConfig } from '../../../models';

const SESSIONS_KEY = 'siparis_ai_sessions_v1';
const RUNTIME_KEY = 'siparis_ai_runtime_v1';

export const DEFAULT_AI_RUNTIME: AiRuntimeConfig = {
  provider: 'local_bi',
  serviceBaseUrl: 'http://localhost:8010',
  modelName: 'deterministic-bi-v1',
  temperature: 0.2,
  numCtx: 8192,
  autoFallbackToLocalBi: true
};

export function createEmptyAiSession(): AiConversationSession {
  const now = new Date().toISOString();
  return { id: `chat_${Date.now().toString(36)}`, title: 'Yeni Sohbet', createdAt: now, updatedAt: now, messages: [] };
}

export function loadAiSessions(): AiConversationSession[] {
  if (typeof localStorage === 'undefined') return [createEmptyAiSession()];
  try {
    const parsed = JSON.parse(localStorage.getItem(SESSIONS_KEY) || '[]') as AiConversationSession[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [createEmptyAiSession()];
  } catch {
    return [createEmptyAiSession()];
  }
}

export function saveAiSessions(next: AiConversationSession[]): void {
  if (typeof localStorage === 'undefined') return;
  try { localStorage.setItem(SESSIONS_KEY, JSON.stringify(next.slice(0, 25))); } catch { /* ignore quota */ }
}

export function loadAiRuntime(): AiRuntimeConfig {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_AI_RUNTIME };
  try {
    const parsed = JSON.parse(localStorage.getItem(RUNTIME_KEY) || 'null') as Partial<AiRuntimeConfig> | null;
    return parsed ? { ...DEFAULT_AI_RUNTIME, ...parsed } : { ...DEFAULT_AI_RUNTIME };
  } catch {
    return { ...DEFAULT_AI_RUNTIME };
  }
}

export function saveAiRuntime(cfg: AiRuntimeConfig): void {
  if (typeof localStorage === 'undefined') return;
  try { localStorage.setItem(RUNTIME_KEY, JSON.stringify(cfg)); } catch { /* ignore */ }
}

export async function readChatAttachment(file: File): Promise<AiChatAttachment> {
  let excerpt = `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`;
  if (/\.(txt|csv|json|md)$/i.test(file.name)) {
    try { excerpt = (await file.text()).slice(0, 600); } catch { /* ignore */ }
  }
  return {
    id: `att_${Date.now().toString(36)}`,
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    excerpt
  };
}

export function downloadSessionMarkdown(session: AiConversationSession): void {
  if (session.messages.length === 0 || typeof document === 'undefined') return;
  const lines = [`# ${session.title}`, ''];
  for (const m of session.messages) {
    lines.push(`## ${m.role === 'user' ? 'Kullanıcı' : `AI Asistan (${m.modelUsed})`}`, m.content, '');
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${session.id}.md`;
  a.click();
  URL.revokeObjectURL(url);
}
