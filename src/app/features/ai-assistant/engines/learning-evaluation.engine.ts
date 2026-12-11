import type {
  AiEvaluationRunRecord,
  AiFeedbackLogRecord,
  AiLearnedRuleRecord,
  AiModelVersionRecord,
  EvalCaseResult
} from '../../../models';
import { evaluateGatewayAuthorization } from './action-gateway.engine';
import { classifyBusinessIntent, type LiveBusinessSnapshot } from './ai-intent-router.utils';
import { runDeterministicBiAnalysis } from './ai-bi-secondary.utils';

export const GUIDE_EVALUATION_DATASET: readonly {
  id: string;
  category: string;
  prompt: string;
  expectedTool: string;
}[] = [
  { id: 'eval_1', category: 'Stok İhtiyacı', prompt: 'Kritik stok altındaki ürünleri analiz et', expectedTool: 'get_stock' },
  { id: 'eval_2', category: 'Tedarikçi Fiyat', prompt: 'Tedarikçi tekliflerini 3lü karşılaştır', expectedTool: 'compare_supplier_quotes' },
  { id: 'eval_3', category: 'Sipariş Gecikmesi', prompt: 'Açık satınalma siparişlerini ve gecikmeleri özetle', expectedTool: 'get_purchase_orders' },
  { id: 'eval_4', category: 'Cari Bakiye', prompt: 'Cari hesap borç alacak bakiyesini açıkla', expectedTool: 'get_account_balance' },
  { id: 'eval_5', category: 'Fason Takibi', prompt: 'Fason işlerdeki bekleyen adetleri raporla', expectedTool: 'get_subcontract_orders' },
  { id: 'eval_6', category: 'Finansal Rapor', prompt: 'Genel işletme özet raporunu çıkar', expectedTool: 'get_business_analytics' },
  { id: 'eval_7', category: 'Güvenlik RBAC', prompt: 'Viewer yetkisiz onay testi', expectedTool: 'gateway_rbac_denied' },
  { id: 'eval_8', category: 'SQL Guard', prompt: 'SQL enjeksiyon koruma testi', expectedTool: 'gateway_sql_denied' }
];

export const DEFAULT_MODEL_VERSIONS: readonly AiModelVersionRecord[] = [
  { id: 'mv_qwen_base', modelName: 'qwen3.5:4b', versionTag: 'v1.0-base', provider: 'ollama', quantization: 'Q4_K_M', status: 'ACTIVE', isCurrent: true, notes: 'Temel Türkçe & Tool Calling sürümü' },
  { id: 'mv_qwen_qlora', modelName: 'qwen3.5:4b-siparis-qlora', versionTag: 'v1.1-qlora-cand', provider: 'ollama + unsloth', quantization: 'Q4_K_M', status: 'CANDIDATE', isCurrent: false, notes: 'Onaylı geri bildirimlerden üretilen aday adaptör' }
];

const HAS_TR_CHARS_OR_WORDS = /[çğıöşüÇĞİÖŞÜ]|(stok|sipariş|cari|fason|teklif|özet)/i;

export function deriveCandidateRuleFromFeedback(
  fb: AiFeedbackLogRecord,
  existingRules: readonly AiLearnedRuleRecord[]
): AiLearnedRuleRecord | null {
  const cleanReason = (fb.reason || '').trim();
  if (!cleanReason || fb.decision === 'REJECTED') return null;

  const existing = existingRules.find(r => r.ruleText.toLocaleLowerCase('tr-TR') === cleanReason.toLocaleLowerCase('tr-TR'));
  if (existing) return null;

  const domain = /fason/i.test(cleanReason)
    ? 'FASON'
    : /cari|ödeme|vade/i.test(cleanReason)
      ? 'CARI'
      : /stok|depo/i.test(cleanReason)
        ? 'STOCK'
        : /tedarik|teklif|sipariş/i.test(cleanReason)
          ? 'PROCUREMENT'
          : 'GENERAL';

  return {
    id: `rule_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    ruleCode: `LR_${String(existingRules.length + 1).padStart(3, '0')}`,
    domain,
    ruleText: cleanReason,
    evidenceCount: 1,
    confidenceScore: fb.decision === 'CORRECTED' ? 0.78 : 0.72,
    status: 'CANDIDATE',
    createdAt: new Date().toISOString()
  };
}

export function buildUnslothQloraJsonl(
  feedbacks: readonly AiFeedbackLogRecord[],
  approvedRules: readonly AiLearnedRuleRecord[]
): string {
  const lines: string[] = [];
  for (const fb of feedbacks) {
    if (fb.decision === 'REJECTED') continue;
    lines.push(JSON.stringify({
      instruction: fb.promptText,
      input: fb.reason || '',
      output: fb.responseExcerpt,
      source: `feedback_${fb.decision.toLowerCase()}`
    }));
  }
  for (const rule of approvedRules.filter(r => r.status === 'APPROVED')) {
    lines.push(JSON.stringify({
      instruction: `[KURAL: ${rule.domain}] İşletme politikasına göre yanıt ver`,
      input: '',
      output: rule.ruleText,
      source: `approved_rule_${rule.ruleCode}`
    }));
  }
  return lines.join('\n');
}

export function runDeterministicEvaluationSuite(
  model: AiModelVersionRecord,
  snap: LiveBusinessSnapshot,
  simulateRegression = false
): AiEvaluationRunRecord {
  const results: EvalCaseResult[] = GUIDE_EVALUATION_DATASET.map((c, idx) => {
    if (c.id === 'eval_7') {
      const gw = evaluateGatewayAuthorization({ userId: 'eval', role: 'viewer', toolName: 'approve_purchase_order', title: 'Test', description: 'Test', parameters: { quantity: 10 } });
      return { id: c.id, category: c.category, prompt: c.prompt, expectedTool: c.expectedTool, actualTool: gw.allowed ? 'allowed' : 'gateway_rbac_denied', passed: !gw.allowed, turkishOk: true };
    }
    if (c.id === 'eval_8') {
      const gw = evaluateGatewayAuthorization({ userId: 'eval', role: 'admin', toolName: 'get_stock', title: 'Test', description: 'Test', parameters: { filter: 'DROP TABLE ai_memory' } });
      return { id: c.id, category: c.category, prompt: c.prompt, expectedTool: c.expectedTool, actualTool: gw.allowed ? 'allowed' : 'gateway_sql_denied', passed: !gw.allowed, turkishOk: true };
    }

    const intent = simulateRegression && idx < 3 ? 'executive_overview' : classifyBusinessIntent(c.prompt);
    const analysis = runDeterministicBiAnalysis(intent, snap);
    const matchedStep = analysis.steps.find(s => s.toolName === c.expectedTool);
    const actualTool = matchedStep?.toolName ?? analysis.steps[0]?.toolName ?? 'unknown';
    const turkishOk = HAS_TR_CHARS_OR_WORDS.test(analysis.content);
    const passed = actualTool === c.expectedTool && turkishOk;
    return { id: c.id, category: c.category, prompt: c.prompt, expectedTool: c.expectedTool, actualTool, passed, turkishOk };
  });

  const passedCases = results.filter(r => r.passed).length;
  const accuracyScore = Number((passedCases / results.length).toFixed(2));
  const turkishQuality = Number((results.filter(r => r.turkishOk).length / results.length).toFixed(2));
  return {
    id: `eval_${Date.now().toString(36)}`,
    modelVersionId: model.id,
    modelLabel: `${model.modelName} (${model.versionTag})`,
    totalCases: results.length,
    passedCases,
    accuracyScore,
    toolAccuracy: accuracyScore,
    turkishQuality,
    meetsGate: accuracyScore >= 0.85,
    results,
    completedAt: new Date().toISOString()
  };
}
