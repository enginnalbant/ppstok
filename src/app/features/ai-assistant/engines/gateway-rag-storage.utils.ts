import type { AiApprovalAction, AiExecutionStep, RagSearchHit, Requisition } from '../../../models';

export const GATEWAY_RAG_STORAGE_KEYS = {
  role: 'siparis_ai_gateway_role_v1',
  approvals: 'siparis_ai_gateway_approvals_v1',
  audit: 'siparis_ai_gateway_audit_v1',
  docs: 'siparis_ai_rag_docs_v1',
  chunks: 'siparis_ai_rag_chunks_v1'
} as const;

export const SAMPLE_SUPPLIER_QUOTE_DOC = {
  fileName: 'Demir_Çelik_2026_Teklif_Fiyat_Listesi.pdf',
  mimeType: 'application/pdf',
  rawText: [
    'TEDARİKÇİ RESMİ FİYAT TEKLİFİ - ANADOLU METAL A.Ş. (Teklif No: TEK-2026-418)',
    'PP001298 | 5MM SAC LEVHA 1500x3000 S235JR | 4280.50 TRY',
    'PP001304 | 3MM GALVANIZ SAC RULO | 3890.00 TRY',
    'Teslim Süresi: Sipariş onayından itibaren 5 iş günü içinde İzmir Merkez Depoya teslim.',
    '---page---',
    'Sayfa 2 - Ödeme Koşulları ve Minimum Sipariş Şartları',
    'YM000412 | LAZER KESİM PROFIL 40x40x3MM | 145.75 USD',
    'Ödeme Vadesi: Fatura tarihinden itibaren 45 gün vadeli havale/EFT.',
    'Not: Döviz bazlı kalemlerde TCMB efektif satış kuru esas alınır.'
  ].join('\n')
};

export function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveStoredJson(key: string, val: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* ignore quota */ }
}

export function generateUniqueId(prefix: string): string {
  const rand = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

export function buildApprovalIdempotencyKey(proposalId: string, actionType: string, scopeId = 'default'): string {
  const cleanScope = (scopeId || 'default').trim() || 'default';
  return `idem:${cleanScope}:${actionType}:${proposalId}`;
}

export function createRequisitionFromPayload(
  prefix: string,
  requestor: string,
  urgency: 'Normal' | 'Kritik',
  notes: string,
  payload: Record<string, unknown>,
  fallbackTitle: string
): Requisition {
  return {
    id: generateUniqueId(prefix),
    productCode: String(payload['productCode'] || 'AI-GENEL'),
    productName: String(payload['productName'] || fallbackTitle),
    quantity: Number(payload['quantity'] || 1),
    urgency,
    requestor,
    notes,
    date: new Date().toISOString().slice(0, 10),
    status: 'Beklemede'
  };
}

export function appendRagHitsToAnalysis(
  baseContent: string,
  baseSteps: AiExecutionStep[],
  baseCitations: string[],
  hits: readonly RagSearchHit[]
): { content: string; steps: AiExecutionStep[]; citations: string[] } {
  if (hits.length === 0) return { content: baseContent, steps: baseSteps, citations: baseCitations };
  const ragLines = hits.map(h => `• [${h.fileName} · ${h.sectionHeading} · %${Math.round(h.score * 100)}] ${h.excerpt}`).join('\n');
  return {
    content: `${baseContent}\n\nYüklenen Belgelerden Eşleşen Kayıtlar (RAG):\n${ragLines}`,
    steps: [...baseSteps, { index: baseSteps.length + 1, toolName: 'search_documents', label: `RAG bilgi tabanında ${hits.length} belge parçası bulundu`, status: 'done', durationMs: 8 }],
    citations: [...baseCitations, ...hits.map(h => `${h.fileName} (${h.sectionHeading})`)]
  };
}

export function buildDecisionNotice(target: AiApprovalAction, decision: 'APPROVED' | 'REJECTED', code: string): string {
  return decision === 'APPROVED' && target.actionType === 'CREATE_PURCHASE_REQUEST'
    ? `Onaylandı: ${code} için satınalma talebi oluşturuldu.`
    : 'Taslak işlem kullanıcı tarafından reddedildi.';
}
