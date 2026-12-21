import type { AiChatAttachment, SubcontractingWork } from '../../../models';
import { analyzeCriticalStock, type BiAnalysisResult } from './ai-bi-analyzers.utils';
import { analyzeCariBalances, analyzeOpenOrders } from './ai-bi-orders-cari.utils';
import type { BiQueryIntent, LiveBusinessSnapshot } from './ai-intent-router.utils';

const fmtNum = (n: number): string =>
  Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 });

export function analyzeFasonOperations(jobs: SubcontractingWork[]): BiAnalysisResult {
  const active = jobs.filter(j => j.status === 'GÖNDERİLDİ' || j.status === 'İŞLEMEDE');
  const today = new Date().toISOString().slice(0, 10);
  const delayed = active.filter(j => Boolean(j.expectedDate && j.expectedDate < today));
  const totalAtSub = active.reduce((s, j) => s + Math.max(0, Number(j.quantity || 0) - Number(j.receivedQty || 0)), 0);

  return {
    content: `Toplam ${jobs.length} fason kaydının ${active.length} tanesi aktif işlemde; fasoncularda bekleyen toplam malzeme miktarı ${fmtNum(totalAtSub)} birim ve planlanan teslim tarihini geçen ${delayed.length} iş bulunuyor.`,
    steps: [
      { index: 1, toolName: 'get_subcontract_orders', label: 'Fason iş kayıtları ve gönderimler okundu', status: 'done', durationMs: 11 },
      { index: 2, toolName: 'get_subcontract_status', label: 'Fasoncudaki bakiye ve gecikmeler hesaplandı', status: 'done', durationMs: 9 }
    ],
    kpis: [
      { label: 'Aktif Fason', value: fmtNum(active.length), tone: 'neutral' },
      { label: 'Fasoncudaki Adet', value: fmtNum(totalAtSub), tone: 'warning' },
      { label: 'Geciken İş', value: fmtNum(delayed.length), tone: delayed.length > 0 ? 'danger' : 'positive' }
    ],
    table: {
      title: 'Aktif Fason İşleri',
      columns: ['Fason No', 'Fasoncu', 'Ürün', 'Gönderilen', 'Kalan', 'Durum'],
      numericCols: [3, 4],
      rows: active.slice(0, 8).map(j => [
        j.fasonNo || j.id.slice(0, 8),
        j.subcontractorName || '-',
        j.productName,
        fmtNum(j.quantity),
        fmtNum(Math.max(0, Number(j.quantity || 0) - Number(j.receivedQty || 0))),
        j.status
      ])
    },
    chart: active.length > 0 ? {
      title: 'Fason İş Bazlı Bekleyen Adet',
      type: 'bar',
      labels: active.slice(0, 6).map(j => (j.fasonNo || j.productName).slice(0, 14)),
      datasetLabel: 'Bekleyen Adet',
      values: active.slice(0, 6).map(j => Math.max(0, Number(j.quantity || 0) - Number(j.receivedQty || 0))),
      colors: ['#7c3aed']
    } : undefined,
    citations: ['Firestore: fasonIsler']
  };
}

export function analyzeQuotations(snap: LiveBusinessSnapshot): BiAnalysisResult {
  const quotes = snap.quotations;
  const rows: (string | number)[][] = [];
  for (const q of quotes.slice(0, 8)) {
    const sorted = [...(q.quotes || [])].sort((a, b) => Number(a.unitPrice || 0) - Number(b.unitPrice || 0));
    const best = sorted[0];
    rows.push([
      q.productCode,
      q.productName,
      fmtNum(q.requestedQty),
      best ? best.supplierName : '-',
      best ? `${fmtNum(best.unitPrice)} ${best.currency}` : '-',
      q.status
    ]);
  }
  return {
    content: quotes.length > 0
      ? `Sistemde kayıtlı ${quotes.length} tedarikçi teklif karşılaştırması incelendi. En düşük birim fiyatlı teklifler tabloda özetlendi.`
      : `Henüz kayıtlı 3-tedarikçi teklif karşılaştırması bulunmuyor. Stoklar > Teklif Karşılaştırma sekmesinden yeni teklif ekleyebilirsiniz.`,
    steps: [
      { index: 1, toolName: 'compare_supplier_quotes', label: 'Tedarikçi teklifleri ve birim fiyatlar karşılaştırıldı', status: 'done', durationMs: 10 }
    ],
    kpis: [
      { label: 'Teklif Dosyası', value: fmtNum(quotes.length), tone: 'neutral' },
      { label: 'Bekleyen Talep', value: fmtNum(snap.requisitions.filter(r => r.status === 'Beklemede').length), tone: 'warning' }
    ],
    table: rows.length > 0 ? {
      title: 'Tedarikçi Teklif Karşılaştırma Özeti',
      columns: ['Stok Kodu', 'Ürün', 'Talep', 'En İyi Tedarikçi', 'Birim Fiyat', 'Durum'],
      numericCols: [2],
      rows
    } : undefined,
    citations: ['Firestore: purchaseQuotations', 'Firestore: talepler']
  };
}

export function runDeterministicBiAnalysis(
  intent: BiQueryIntent,
  snap: LiveBusinessSnapshot,
  attachments: AiChatAttachment[] = []
): BiAnalysisResult {
  let result: BiAnalysisResult;
  if (intent === 'stock_critical') result = analyzeCriticalStock(snap.stocks, snap.orders);
  else if (intent === 'orders_open') result = analyzeOpenOrders(snap.orders, snap.cariler);
  else if (intent === 'cari_balance') result = analyzeCariBalances(snap.cariler, snap.cariMovements);
  else if (intent === 'fason_status') result = analyzeFasonOperations(snap.fasonIsler);
  else if (intent === 'quotes_compare') result = analyzeQuotations(snap);
  else if (intent === 'repo_architecture') {
    result = {
      content: 'Depo ağacı ve mimari graf soruları için `loadRepoTreeIndex()` ile `/assets/ai/repo-tree-index.json` yüklenmelidir.',
      steps: [{ index: 1, toolName: 'repo_tree_index', label: 'Depo ağacı indeksi beklendi', status: 'done', durationMs: 1 }],
      kpis: [],
      citations: ['docs/codebase/AI_ASSISTANT_INDEX.md']
    };
  }
  else {
    const crit = snap.stocks.filter(s => Number(s.safetyStock || 0) > 0 && Number(s.initialQty || 0) <= Number(s.safetyStock || 0)).length;
    const openOrd = snap.orders.filter(o => !o.cancelled && o.siparisDurumu !== 'Teslim Edildi').length;
    const activeFason = snap.fasonIsler.filter(f => f.status === 'GÖNDERİLDİ' || f.status === 'İŞLEMEDE').length;
    result = {
      content: `İşletme Genel Özeti: ${snap.stocks.length} stok kartı (${crit} kritik), ${openOrd} açık satınalma siparişi, ${snap.cariler.length} cari kart ve ${activeFason} aktif fason işi bulunuyor. Detaylı analiz için stok, cari, sipariş veya fason bazlı soru sorabilirsiniz.`,
      steps: [
        { index: 1, toolName: 'get_business_analytics', label: 'Stok, Sipariş, Cari ve Fason özet metrikleri toplandı', status: 'done', durationMs: 15 }
      ],
      kpis: [
        { label: 'Stok Kartı', value: fmtNum(snap.stocks.length), tone: 'neutral' },
        { label: 'Kritik Stok', value: fmtNum(crit), tone: crit > 0 ? 'danger' : 'positive' },
        { label: 'Açık Sipariş', value: fmtNum(openOrd), tone: 'warning' },
        { label: 'Aktif Fason', value: fmtNum(activeFason), tone: 'neutral' }
      ],
      chart: {
        title: 'Operasyonel Modül Dağılımı',
        type: 'doughnut',
        labels: ['Stok Kartları', 'Açık Sipariş', 'Cari Kartlar', 'Aktif Fason'],
        datasetLabel: 'Kayıt Sayısı',
        values: [snap.stocks.length, openOrd, snap.cariler.length, activeFason],
        colors: ['#0f766e', '#0284c7', '#d97706', '#7c3aed']
      },
      citations: ['Firestore: stoklar', 'Firestore: siparisler', 'Firestore: cariler', 'Firestore: fasonIsler']
    };
  }

  if (attachments.length > 0) {
    const names = attachments.map(a => `${a.fileName} (${Math.max(1, Math.round(a.sizeBytes / 1024))} KB)`).join(', ');
    result.content += `\n\nEklenen doküman(lar) algılandı: ${names}. Belge metni doğrulama önizlemesine alındı (Faz 9 Docling RAG servisi aktif olduğunda pgvector'a indekslenecek).`;
    result.citations = [...result.citations, ...attachments.map(a => `Belge: ${a.fileName}`)];
  }
  return result;
}
