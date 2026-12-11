import type {
  AiApprovalAction,
  AiChartPayload,
  AiExecutionStep,
  AiKpiItem,
  AiTablePayload,
  Siparis,
  StokKarti
} from '../../../models';

export interface BiAnalysisResult {
  content: string;
  steps: AiExecutionStep[];
  kpis: AiKpiItem[];
  table?: AiTablePayload;
  chart?: AiChartPayload;
  approval?: AiApprovalAction;
  citations: string[];
}

const fmtNum = (n: number): string =>
  Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 });

export function analyzeCriticalStock(stocks: StokKarti[], orders: Siparis[]): BiAnalysisResult {
  const incomingByCode = new Map<string, number>();
  for (const ord of orders) {
    if (ord.cancelled) continue;
    for (const item of ord.items || []) {
      const delivered = (item.deliveries || []).reduce((s, d) => s + Number(d.quantity || 0), 0);
      const pending = Math.max(0, Number(item.quantity || 0) - delivered);
      if (pending > 0) {
        incomingByCode.set(item.productCode, (incomingByCode.get(item.productCode) || 0) + pending);
      }
    }
  }

  const enriched = stocks.map(st => {
    const qty = Number(st.initialQty || 0);
    const min = Number(st.safetyStock || 0);
    const incoming = incomingByCode.get(st.productCode) || 0;
    const shortage = Math.max(0, min - (qty + incoming));
    return { st, qty, min, incoming, shortage };
  });

  const critical = enriched
    .filter(x => x.min > 0 && x.qty <= x.min)
    .sort((a, b) => b.shortage - a.shortage || a.qty - b.qty);

  const top = (critical.length > 0 ? critical : enriched.slice(0, 6)).slice(0, 8);
  const topCritical = critical[0];
  const totalShortage = critical.reduce((s, c) => s + c.shortage, 0);

  const content = critical.length > 0
    ? `Canlı envanterde toplam ${stocks.length} stok kartı tarandı. Emniyet stoğu sınırında veya altında ${critical.length} kritik ürün tespit edildi (net açık: ${fmtNum(totalShortage)} birim). En acil kalem: ${topCritical.st.productCode} (${topCritical.st.productName}) — mevcut ${fmtNum(topCritical.qty)} ${topCritical.st.unit}, emniyet hedefi ${fmtNum(topCritical.min)} ${topCritical.st.unit}.`
    : `Toplam ${stocks.length} stok kartı incelendi; emniyet stoğu tanımlı ürünler arasında kritik eşik altında kalan kayıt bulunmadı. Aşağıda mevcut stok özeti yer alıyor.`;

  const approval: AiApprovalAction | undefined = topCritical && topCritical.shortage > 0
    ? {
        id: `apr_req_${topCritical.st.id}_${Date.now().toString(36)}`,
        actionType: 'CREATE_PURCHASE_REQUEST',
        title: `Satınalma Talebi Taslağı: ${topCritical.st.productCode}`,
        description: `${topCritical.st.productName} için ${fmtNum(topCritical.shortage)} ${topCritical.st.unit} acil satınalma talebi oluşturulsun mu?`,
        targetEntityId: topCritical.st.id,
        payload: {
          productCode: topCritical.st.productCode,
          productName: topCritical.st.productName,
          quantity: topCritical.shortage,
          urgency: 'Kritik'
        },
        status: 'PENDING_APPROVAL'
      }
    : undefined;

  return {
    content,
    steps: [
      { index: 1, toolName: 'get_stock', label: 'Stok kartları ve emniyet eşikleri incelendi', status: 'done', durationMs: 14 },
      { index: 2, toolName: 'get_purchase_orders', label: 'Açık siparişlerden bekleyen girişler hesaplandı', status: 'done', durationMs: 11 },
      { index: 3, toolName: 'analyze_reorder', label: 'Kritik stok açıkları ve öneri taslağı hazırlandı', status: 'done', durationMs: 8 }
    ],
    kpis: [
      { label: 'Toplam Kart', value: fmtNum(stocks.length), tone: 'neutral' },
      { label: 'Kritik Ürün', value: fmtNum(critical.length), tone: critical.length > 0 ? 'danger' : 'positive' },
      { label: 'Net Eksik', value: fmtNum(totalShortage), tone: totalShortage > 0 ? 'warning' : 'positive' }
    ],
    table: {
      title: critical.length > 0 ? 'Kritik Stok Listesi' : 'Stok Özeti (İlk 8)',
      columns: ['Stok Kodu', 'Ürün Adı', 'Mevcut', 'Emniyet', 'Yolda', 'Net Eksik'],
      numericCols: [2, 3, 4, 5],
      rows: top.map(x => [x.st.productCode, x.st.productName, fmtNum(x.qty), fmtNum(x.min), fmtNum(x.incoming), fmtNum(x.shortage)])
    },
    chart: top.length > 0 ? {
      title: critical.length > 0 ? 'Kritik Ürünlerde Net Stok Açığı (Eksik Miktar)' : 'Örnek Ürün Stok Miktarları',
      type: 'bar',
      labels: top.slice(0, 6).map(x => x.st.productCode),
      datasetLabel: critical.length > 0 ? 'Net Eksik' : 'Mevcut Miktar',
      values: top.slice(0, 6).map(x => (critical.length > 0 ? x.shortage : x.qty)),
      colors: top.slice(0, 6).map(x => (x.shortage > 0 ? '#dc2626' : '#0f766e'))
    } : undefined,
    approval,
    citations: ['Firestore: stoklar', 'Firestore: siparisler', 'Deterministik Stok Motoru']
  };
}
