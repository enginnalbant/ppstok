import type {
  AiRoleDefinition,
  AiToolPolicyEntry,
  AiUserRole,
  GatewayApprovalRecord,
  GatewayAuditEntry,
  GatewayDecisionStatus
} from '../../../models';

export const AI_ROLE_DEFINITIONS: readonly AiRoleDefinition[] = [
  { id: 'viewer', label: 'İzleyici (Viewer)', allowedTiers: ['READ'], summary: 'Yalnızca okuma ve RAG/BI sorgu araçları' },
  { id: 'operator', label: 'Operatör', allowedTiers: ['READ', 'DRAFT'], summary: 'Okuma + taslak talep/teklif/rapor oluşturma' },
  { id: 'procurement_manager', label: 'Satınalma Yöneticisi', allowedTiers: ['READ', 'DRAFT', 'APPROVAL_REQUIRED'], summary: 'Satınalma & stok onaylarını yürütme yetkisi' },
  { id: 'finance_manager', label: 'Finans Yöneticisi', allowedTiers: ['READ', 'DRAFT', 'APPROVAL_REQUIRED'], summary: 'Ödeme planı ve mutabakat onay yetkisi' },
  { id: 'admin', label: 'Sistem Yöneticisi', allowedTiers: ['READ', 'DRAFT', 'APPROVAL_REQUIRED'], summary: 'Tam Gateway RBAC & denetim yetkisi' }
];

export const AI_TOOL_POLICY_CATALOG: readonly AiToolPolicyEntry[] = [
  { name: 'get_stock', tier: 'READ', module: 'Stok', description: 'Canlı stok bakiyesi sorgular' },
  { name: 'get_stock_history', tier: 'READ', module: 'Stok', description: 'Stok hareket tarihçesini okur' },
  { name: 'get_product_details', tier: 'READ', module: 'Stok', description: 'Ürün kartı ve emniyet stok bilgisini okur' },
  { name: 'get_supplier_prices', tier: 'READ', module: 'Satınalma', description: 'Tedarikçi geçmiş birim fiyatlarını okur' },
  { name: 'get_purchase_requests', tier: 'READ', module: 'Satınalma', description: 'Açık satınalma taleplerini listeler' },
  { name: 'get_purchase_orders', tier: 'READ', module: 'Satınalma', description: 'Satınalma sipariş durumlarını sorgular' },
  { name: 'get_subcontract_orders', tier: 'READ', module: 'Fason', description: 'Fason iş emirlerini listeler' },
  { name: 'get_subcontract_status', tier: 'READ', module: 'Fason', description: 'Fasoncudaki miktar ve gecikmeleri hesaplar' },
  { name: 'get_account_balance', tier: 'READ', module: 'Cari', description: 'Cari hesap borç/alacak bakiyesi okur' },
  { name: 'get_account_transactions', tier: 'READ', module: 'Cari', description: 'Cari hesap ekstre hareketlerini okur' },
  { name: 'get_graph_relationships', tier: 'READ', module: 'Graf & RAG', description: 'LadybugDB çok adımlı ilişkileri okur' },
  { name: 'get_business_analytics', tier: 'READ', module: 'Rapor', description: 'Operasyonel KPI metriklerini hesaplar' },
  { name: 'search_documents', tier: 'READ', module: 'Graf & RAG', description: 'Vektör + metin belge araması yapar' },
  { name: 'create_purchase_request_draft', tier: 'DRAFT', module: 'Satınalma', description: 'Satınalma talep taslağı hazırlar' },
  { name: 'create_rfq_draft', tier: 'DRAFT', module: 'Satınalma', description: 'Teklif isteme (RFQ) taslağı oluşturur' },
  { name: 'create_purchase_order_draft', tier: 'DRAFT', module: 'Satınalma', description: 'Satınalma sipariş taslağı hazırlar' },
  { name: 'create_subcontract_order_draft', tier: 'DRAFT', module: 'Fason', description: 'Fason iş emri taslağı oluşturur' },
  { name: 'create_payment_plan_draft', tier: 'DRAFT', module: 'Cari', description: 'Ödeme planı önerisi taslağı hazırlar' },
  { name: 'create_pdf_report', tier: 'DRAFT', module: 'Rapor', description: 'PDF rapor çıktısı üretir' },
  { name: 'create_excel_report', tier: 'DRAFT', module: 'Rapor', description: 'Excel workbook çıktısı üretir' },
  { name: 'approve_purchase_order', tier: 'APPROVAL_REQUIRED', module: 'Satınalma', description: 'Onaylı satınalma talebini Core DB’ye işler' },
  { name: 'confirm_stock_adjustment', tier: 'APPROVAL_REQUIRED', module: 'Stok', description: 'Stok sayım/düzeltme hareketini onaylar' },
  { name: 'submit_supplier_order', tier: 'APPROVAL_REQUIRED', module: 'Satınalma', description: 'Tedarikçiye sipariş gönderimini kesinleştirir' },
  { name: 'record_payment', tier: 'APPROVAL_REQUIRED', module: 'Cari', description: 'Cari ödeme hareketini resmi deftere işler' },
  { name: 'finalize_subcontract_receipt', tier: 'APPROVAL_REQUIRED', module: 'Fason', description: 'Fason mal kabulünü kesinleştirir' }
];

const RAW_SQL_RE = /\b(DROP|DELETE|TRUNCATE|ALTER|UPDATE|INSERT\s+INTO|SELECT\s+\*\s+FROM)\b/i;
export const GATEWAY_LIMITS = { maxQuantity: 50_000, maxAmountTry: 2_500_000 } as const;

export interface GatewayEvalRequest {
  userId: string;
  role: AiUserRole;
  toolName: string;
  title: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface GatewayEvalResult {
  allowed: boolean;
  status: GatewayDecisionStatus;
  reason: string;
  approval?: GatewayApprovalRecord;
  audit: GatewayAuditEntry;
}

function makeCorrelationId(): string {
  return `corr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function buildAudit(
  req: GatewayEvalRequest,
  action: string,
  approvalStatus: GatewayAuditEntry['approvalStatus'],
  summary: string,
  correlationId: string
): GatewayAuditEntry {
  return {
    id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    userId: req.userId,
    role: req.role,
    toolName: req.toolName,
    action,
    approvalStatus,
    summary,
    parametersPreview: JSON.stringify(req.parameters).slice(0, 140),
    correlationId,
    occurredAt: new Date().toISOString(),
    immutable: true
  };
}

export function roleAllowsApprovalDecision(role: AiUserRole): boolean {
  const def = AI_ROLE_DEFINITIONS.find(r => r.id === role);
  return Boolean(def?.allowedTiers.includes('APPROVAL_REQUIRED'));
}

export function evaluateGatewayAuthorization(req: GatewayEvalRequest): GatewayEvalResult {
  const corrId = makeCorrelationId();
  const policy = AI_TOOL_POLICY_CATALOG.find(t => t.name === req.toolName);
  if (!policy) {
    const reason = `Tanımsız araç engellendi: ${req.toolName}`;
    return { allowed: false, status: 'DENIED', reason, audit: buildAudit(req, 'CATALOG_CHECK', 'DENIED', reason, corrId) };
  }

  const roleDef = AI_ROLE_DEFINITIONS.find(r => r.id === req.role) ?? AI_ROLE_DEFINITIONS[0];
  if (!roleDef.allowedTiers.includes(policy.tier)) {
    const reason = `RBAC Engeli: '${roleDef.label}' rolü '${policy.tier}' seviyesindeki '${req.toolName}' aracını çalıştıramaz.`;
    return { allowed: false, status: 'DENIED', reason, audit: buildAudit(req, 'RBAC_CHECK', 'DENIED', reason, corrId) };
  }

  const serialized = JSON.stringify(req.parameters);
  if (RAW_SQL_RE.test(serialized)) {
    const reason = 'Güvenlik İhlali: AI doğrudan SQL çalıştıramaz (Guide §14.1).';
    return { allowed: false, status: 'DENIED', reason, audit: buildAudit(req, 'SQL_GUARD', 'DENIED', reason, corrId) };
  }

  const qty = req.parameters['quantity'];
  if (qty !== undefined && qty !== null && qty !== '') {
    const q = Number(qty);
    if (!Number.isFinite(q) || q <= 0 || q > GATEWAY_LIMITS.maxQuantity) {
      const reason = `Politika İhlali: Miktar 1 ile ${GATEWAY_LIMITS.maxQuantity.toLocaleString('tr-TR')} arasında olmalıdır.`;
      return { allowed: false, status: 'DENIED', reason, audit: buildAudit(req, 'LIMIT_CHECK', 'DENIED', reason, corrId) };
    }
  }

  const amount = req.parameters['amount'];
  if (amount !== undefined && amount !== null && amount !== '') {
    const a = Number(amount);
    if (!Number.isFinite(a) || a <= 0 || a > GATEWAY_LIMITS.maxAmountTry) {
      const reason = `Politika İhlali: Tutar 1 ile ${GATEWAY_LIMITS.maxAmountTry.toLocaleString('tr-TR')} TRY limitini aşamaz.`;
      return { allowed: false, status: 'DENIED', reason, audit: buildAudit(req, 'LIMIT_CHECK', 'DENIED', reason, corrId) };
    }
  }

  if (policy.tier === 'APPROVAL_REQUIRED') {
    const approval: GatewayApprovalRecord = {
      id: `apr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      toolName: req.toolName,
      requestedBy: req.userId,
      requestedRole: req.role,
      title: req.title,
      description: req.description,
      parameters: req.parameters,
      status: 'PENDING_APPROVAL',
      correlationId: corrId,
      createdAt: new Date().toISOString()
    };
    const reason = `Sunucu onay kuyruğuna alındı (${approval.id}). Core DB yazımı insan onayı bekliyor.`;
    return { allowed: true, status: 'PENDING_APPROVAL', reason, approval, audit: buildAudit(req, 'QUEUE_APPROVAL', 'PENDING', reason, corrId) };
  }

  const reason = `${policy.tier} yetkisi doğrulandı ve politika limitleri geçti.`;
  return { allowed: true, status: 'EXECUTED', reason, audit: buildAudit(req, 'EXECUTE', 'NOT_REQUIRED', reason, corrId) };
}
