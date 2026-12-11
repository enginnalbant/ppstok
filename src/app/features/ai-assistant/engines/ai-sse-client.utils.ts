import type { AiExecutionStep, AiRuntimeConfig, AiRuntimeProviderId } from '../../../models';

export interface AiServiceHealthResult {
  reachable: boolean;
  provider: string;
  availableModels: string[];
  error?: string;
}

export interface StreamRemoteChatResult {
  ok: boolean;
  text: string;
  steps: AiExecutionStep[];
  error?: string;
}

export async function probeAiServiceHealth(
  serviceBaseUrl: string,
  provider: AiRuntimeProviderId
): Promise<AiServiceHealthResult> {
  if (!serviceBaseUrl.trim() || provider === 'local_bi') {
    return { reachable: true, provider: 'local_bi', availableModels: ['deterministic-bi-v1'] };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const url = `${serviceBaseUrl.replace(/\/$/, '')}/api/health/ai?provider=${encodeURIComponent(provider)}`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return { reachable: false, provider, availableModels: [], error: `HTTP ${res.status}` };
    const data = (await res.json()) as { reachable?: boolean; availableModels?: string[]; error?: string };
    return {
      reachable: Boolean(data.reachable),
      provider,
      availableModels: Array.isArray(data.availableModels) ? data.availableModels : [],
      error: data.error
    };
  } catch (err) {
    return {
      reachable: false,
      provider,
      availableModels: [],
      error: err instanceof Error ? err.message : 'Bağlantı kurulamadı'
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function streamRemoteAiChat(
  config: AiRuntimeConfig,
  payload: {
    message: string;
    sessionId: string;
    liveSnapshot: Record<string, unknown>;
    learnedRules?: string[];
  },
  onStep: (step: AiExecutionStep) => void,
  onToken: (chunk: string) => void
): Promise<StreamRemoteChatResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  const steps: AiExecutionStep[] = [];
  let text = '';

  try {
    const url = `${config.serviceBaseUrl.replace(/\/$/, '')}/api/ai/chat`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: payload.message,
        session_id: payload.sessionId,
        provider: config.provider,
        model_name: config.modelName,
        live_snapshot: payload.liveSnapshot,
        learned_rules: payload.learnedRules || []
      }),
      signal: ctrl.signal
    });
    clearTimeout(timer);

    if (!res.ok || !res.body) {
      return { ok: false, text: '', steps, error: `AI servisi yanıt vermedi (HTTP ${res.status})` };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = 'message';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (line.startsWith('event:')) currentEvent = line.slice(6).trim();
        else if (line.startsWith('data:')) {
          const parsed = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
          if (currentEvent === 'step') {
            const step = parsed as unknown as AiExecutionStep;
            steps.push(step);
            onStep(step);
          } else if (currentEvent === 'token' && typeof parsed['text'] === 'string') {
            text += parsed['text'];
            onToken(parsed['text']);
          } else if (currentEvent === 'error') {
            return { ok: false, text, steps, error: String(parsed['message'] || 'Model hatası') };
          }
        }
      }
    }
    return { ok: text.length > 0, text, steps };
  } catch (err) {
    clearTimeout(timer);
    return { ok: false, text, steps, error: err instanceof Error ? err.message : 'SSE bağlantı hatası' };
  }
}
