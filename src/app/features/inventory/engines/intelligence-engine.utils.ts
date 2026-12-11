import type {
  IntelligenceInsight, InventoryIntelligenceExtensionPoint, InventoryLedgerEntry, InventorySettings,
  PurchaseQuotationComparison, Siparis, StockItem, StockLocation, StokKarti, Warehouse
} from '../../../models';
import { detectRepeatedDiscrepancies } from './ledger-engine.utils';
import { computePurchaseRequirements, evaluateQuotationComparison } from './purchasing-engine.utils';
import { computePartStockSummary } from './stock-engine.utils';
import { computeWarehouseUtilization } from './warehouse-engine.utils';

export const INVENTORY_EXTENSION_POINTS: readonly InventoryIntelligenceExtensionPoint[] = [
  { id: 'deterministic-rules-v1', name: 'Kural Tabanlı Envanter Motoru', kind: 'rule_engine', active: true, description: 'Stok eşiği, depo doluluk, satın alma kapsamı, fiyat sapması ve olağandışı hareket tespiti.' },
  { id: 'ai-advisor-hook', name: 'Harici Yapay Zeka Danışman Kancası (Pasif)', kind: 'ai_advisor_hook', active: false, description: 'İleride talep tahmini veya anomali açıklama servisi bağlamak için temiz arayüz.' },
  { id: 'custom-barcode-parser-hook', name: 'Özel Barkod Çözümleyici Kancası', kind: 'barcode_parser_hook', active: true, description: 'InvenTree kısa/JSON formatına ek GS1-128 veya tedarikçi barkodu ekleme noktası.' }
];

export interface IntelligenceInput {
  parts: StokKarti[];
  stockItems: StockItem[];
  warehouses: Warehouse[];
  locations: StockLocation[];
  ledger: InventoryLedgerEntry[];
  orders: Siparis[];
  quotations: PurchaseQuotationComparison[];
  settings: InventorySettings;
}

export function evaluateRuleBasedIntelligence(input: IntelligenceInput): IntelligenceInsight[] {
  const insights: IntelligenceInsight[] = [];
  const activeParts = input.parts.filter(p => !p.archived);

  // 1. Stock Intelligence
  for (const req of computePurchaseRequirements(activeParts, input.stockItems, input.orders).slice(0, 4)) {
    insights.push({
      id: `ins_short_${req.partId}`, category: 'stock',
      severity: req.urgency === 'Kritik' ? 'critical' : 'warning',
      title: `${req.productCode} — ${req.urgency} Stok Eksiği`,
      explanation: req.explanation, basisLabel: 'Doğrulanmış Veri',
      metricText: `Kullanılabilir ${req.available} + Gelen ${req.incoming} / Emniyet ${req.safetyStock}`,
      targetView: 'stock', entityCode: req.productCode, recommendedQty: req.recommendedOrderQty
    });
  }
  for (const part of activeParts) {
    const sum = computePartStockSummary(part, input.stockItems, input.orders, input.settings.lowStockWarningRatio);
    if (sum.health === 'excess' && sum.maxStock > 0) {
      insights.push({
        id: `ins_excess_${part.id}`, category: 'stock', severity: 'info',
        title: `${part.productCode} — Fazla Stok`,
        explanation: `Mevcut stok (${sum.onHand} ${part.unit}), üst sınır (${sum.maxStock} ${part.unit}) değerini aşıyor.`,
        basisLabel: 'Doğrulanmış Veri', metricText: `+${sum.onHand - sum.maxStock} ${part.unit}`,
        targetView: 'stock', entityCode: part.productCode
      });
    }
  }

  // 2. Purchasing Intelligence (linked to product overview inside Stock Ledger)
  for (const q of input.quotations) {
    const ev = evaluateQuotationComparison(q);
    if (ev.quoteCount >= 2 && ev.savingsVsHighest > 0 && ev.bestPriceSlot) {
      insights.push({
        id: `ins_quote_${q.id}`, category: 'purchasing', severity: 'info',
        title: `${q.productCode} — 3 Teklif Tasarruf Fırsatı`,
        explanation: `${ev.quoteCount} teklif arasında en iyi fiyat (${ev.bestPriceSlot.supplierName}) en yükseğe göre ${ev.savingsVsHighest.toLocaleString('tr-TR')} ${ev.bestPriceSlot.currency} avantaj sağlıyor.`,
        basisLabel: 'Doğrulanmış Veri', metricText: `${ev.savingsVsHighest.toLocaleString('tr-TR')} ${ev.bestPriceSlot.currency}`,
        targetView: 'products', entityCode: q.productCode
      });
    }
    if (ev.deltaVsHistoricalPct !== null && ev.deltaVsHistoricalPct >= 12 && ev.bestPriceSlot) {
      insights.push({
        id: `ins_spike_${q.id}`, category: 'purchasing', severity: 'warning',
        title: `${q.productCode} — Tarihsel Fiyat Artışı`,
        explanation: `En düşük güncel teklif (${ev.bestPriceSlot.unitPrice}), geçmiş ortalamanın (${q.historicalAvgPrice}) %${ev.deltaVsHistoricalPct} üzerinde.`,
        basisLabel: 'Kural Tabanlı Tahmin', metricText: `+%${ev.deltaVsHistoricalPct}`,
        targetView: 'products', entityCode: q.productCode
      });
    }
  }

  // 3. Operational Intelligence
  const whUtils = computeWarehouseUtilization(input.warehouses, input.locations, input.stockItems, activeParts, input.settings.warehouseCapacityWarningPct);
  for (const wh of whUtils) {
    if (wh.utilizationPct >= input.settings.warehouseCapacityWarningPct) {
      insights.push({
        id: `ins_wh_${wh.warehouse.id}`, category: 'operational',
        severity: wh.status === 'critical' ? 'critical' : 'warning',
        title: `${wh.warehouse.name} — Yüksek Doluluk`,
        explanation: `Doluluk %${wh.utilizationPct} seviyesine ulaştı (uyarı eşiği %${input.settings.warehouseCapacityWarningPct}).`,
        basisLabel: 'Doğrulanmış Veri', metricText: `%${wh.utilizationPct} (${wh.totalQty}/${wh.warehouse.totalCapacity})`,
        targetView: 'warehouses'
      });
    }
  }
  for (const disc of detectRepeatedDiscrepancies(input.ledger, 2).slice(0, 3)) {
    insights.push({
      id: `ins_disc_${disc.productCode}`, category: 'operational', severity: 'warning',
      title: `${disc.productCode} — Tekrarlayan Sayım Farkı`,
      explanation: `${disc.adjustmentCount} kez düzeltme kaydedildi (net fark: ${disc.netAdjustmentDelta}). Fiziksel raf kontrolü önerilir.`,
      basisLabel: 'Doğrulanmış Veri', metricText: `${disc.adjustmentCount} düzeltme`,
      targetView: 'movements', entityCode: disc.productCode
    });
  }
  const issues = input.ledger.filter(l => l.operationType === 'ISSUE' && Math.abs(l.quantityDelta) > 0);
  if (issues.length >= 4) {
    const avgOut = issues.reduce((s, e) => s + Math.abs(e.quantityDelta), 0) / issues.length;
    const spike = issues.find(e => Math.abs(e.quantityDelta) > avgOut * 2.5);
    if (spike) {
      insights.push({
        id: `ins_anom_${spike.id}`, category: 'operational', severity: 'warning',
        title: `${spike.productCode} — Olağandışı Çıkış`,
        explanation: `${Math.abs(spike.quantityDelta)} adetlik çıkış, ortalama çıkışın (${Math.round(avgOut)}) 2.5 katını aştı.`,
        basisLabel: 'Kural Tabanlı Tahmin', metricText: `${Math.abs(spike.quantityDelta)} adet`,
        targetView: 'movements', entityCode: spike.productCode
      });
    }
  }

  const rank = { critical: 0, warning: 1, info: 2 };
  return insights.sort((a, b) => rank[a.severity] - rank[b.severity]);
}
