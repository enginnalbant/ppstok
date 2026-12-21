/**
 * Canonical AI Backend API Client (ADR-002 / ADR-004).
 * Sends authenticated Bearer requests to FastAPI / Rust ai-platform-api endpoints.
 */
import type { AiUserRole, GatewayAuditEntry, RagDocumentRecord, RagSearchHit } from '../../../models';

export interface CanonicalApiConfig {
  baseUrl: string;
  getIdToken: () => Promise<string | null>;
}

export interface RemoteApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  status?: number;
}

async function requestJson<T>(
  cfg: CanonicalApiConfig,
  path: string,
  init: RequestInit = {}
): Promise<RemoteApiResult<T>> {
  const base = cfg.baseUrl.trim().replace(/\/+$/, '');
  if (!base) return { ok: false, error: 'Canonical AI API URL tanımlı değil.' };
  const token = await cfg.getIdToken();
  if (!token) return { ok: false, error: 'Doğrulanmış Bearer oturum tokenı bulunamadı.' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(init.headers ?? {})
      },
      signal: ctrl.signal
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      return { ok: false, status: res.status, error: `HTTP ${res.status}: ${detail.slice(0, 160) || res.statusText}` };
    }
    return { ok: true, status: res.status, data: (await res.json()) as T };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Ağ bağlantı hatası' };
  } finally {
    clearTimeout(timer);
  }
}

export function postCanonicalDocumentIngest(
  cfg: CanonicalApiConfig,
  payload: { fileName: string; mimeType: string; rawText: string }
): Promise<RemoteApiResult<{ document: RagDocumentRecord }>> {
  return requestJson(cfg, '/api/ai/documents/ingest', {
    method: 'POST',
    body: JSON.stringify({
      file_name: payload.fileName,
      mime_type: payload.mimeType,
      raw_text: payload.rawText
    })
  });
}

export function fetchCanonicalDocuments(
  cfg: CanonicalApiConfig
): Promise<RemoteApiResult<{ documents: RagDocumentRecord[] }>> {
  return requestJson(cfg, '/api/ai/documents', { method: 'GET' });
}

export function postCanonicalDocumentVerify(
  cfg: CanonicalApiConfig,
  docId: string,
  status: 'VERIFIED' | 'REJECTED'
): Promise<RemoteApiResult<{ document: RagDocumentRecord }>> {
  return requestJson(cfg, `/api/ai/documents/${encodeURIComponent(docId)}/verify`, {
    method: 'POST',
    body: JSON.stringify({ status })
  });
}

export function searchCanonicalDocuments(
  cfg: CanonicalApiConfig,
  query: string,
  topK = 5,
  verifiedOnly = false
): Promise<RemoteApiResult<{ matches: RagSearchHit[] }>> {
  const qs = new URLSearchParams({
    query,
    top_k: String(topK),
    verified_only: String(verifiedOnly)
  });
  return requestJson(cfg, `/api/ai/documents/search?${qs.toString()}`, { method: 'GET' });
}

export function createGatewayAuditEntry(
  role: AiUserRole,
  toolName: string,
  action: string,
  approvalStatus: GatewayAuditEntry['approvalStatus'],
  summary: string,
  parameters: Record<string, unknown>
): GatewayAuditEntry {
  return {
    id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    userId: `user_${role}`,
    role,
    toolName,
    action,
    approvalStatus,
    summary,
    parametersPreview: JSON.stringify(parameters).slice(0, 140),
    correlationId: `corr_${Date.now().toString(36)}`,
    occurredAt: new Date().toISOString(),
    immutable: true
  };
}
