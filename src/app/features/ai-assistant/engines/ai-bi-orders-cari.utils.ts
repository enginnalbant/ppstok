import type { Cari, CariMovement, Siparis } from '../../../models';
import type { BiAnalysisResult } from './ai-bi-analyzers.utils';

const fmtNum = (n: number): string =>
  Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 });

export function analyzeOpenOrders(orders: Siparis[], cariler: Cari[]): BiAnalysisResult {
  const cariMap = new Map(cariler.map(c => [c.id, c.name]));
  const active = orders.filter(o => !o.cancelled && o.siparisDurumu !== 'Teslim Edildi');
  const rows: (string | number)[][] = [];
  const bySupplier = new Map<string, number>();

  for (const ord of active) {
    const supplier = cariMap.get(ord.cariId) || 'Bilinmeyen Cari';
    let ordered = 0;
    let delivered = 0;
    for (const it of ord.items || []) {
      ordered += Number(it.quantity || 0);
      delivered += (it.deliveries || []).reduce((s, d) => s + Number(d.quantity || 0), 0);
    }
    const remaining = Math.max(0, ordered - delivered);
    bySupplier.set(supplier, (bySupplier.get(supplier) || 0) + remaining);
    rows.push([ord.orderNo, supplier, ord.date, fmtNum(ordered), fmtNum(remaining), ord.siparisDurumu || 'Açık']);
  }

  const topSup = [...bySupplier.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  return {
    content: `Toplam ${orders.length} sipariş kaydından ${active.length} tanesi aktif/açık durumda. Tedarikçi bazlı kalan teslimat miktarları aşağıda özetlendi.`,
    steps: [
      { index: 1, toolName: 'get_purchase_orders', label: 'Aktif satınalma siparişleri tarandı', status: 'done', durationMs: 12 },
      { index: 2, toolName: 'get_suppliers', label: 'Tedarikçi cari kayıtları eşleştirildi', status: 'done', durationMs: 9 }
    ],
    kpis: [
      { label: 'Toplam Sipariş', value: fmtNum(orders.length), tone: 'neutral' },
      { label: 'Açık Sipariş', value: fmtNum(active.length), tone: active.length > 0 ? 'warning' : 'positive' },
      { label: 'Aktif Tedarikçi', value: fmtNum(bySupplier.size), tone: 'neutral' }
    ],
    table: {
      title: 'Açık Satınalma Siparişleri',
      columns: ['Sipariş No', 'Tedarikçi', 'Tarih', 'Sipariş', 'Kalan', 'Durum'],
      numericCols: [3, 4],
      rows: rows.slice(0, 8)
    },
    chart: topSup.length > 0 ? {
      title: 'Tedarikçi Bazlı Bekleyen Miktar',
      type: 'bar',
      labels: topSup.map(([name]) => name.slice(0, 16)),
      datasetLabel: 'Kalan Miktar',
      values: topSup.map(([, val]) => val),
      colors: ['#0284c7']
    } : undefined,
    citations: ['Firestore: siparisler', 'Firestore: cariler']
  };
}

export function analyzeCariBalances(cariler: Cari[], movements: CariMovement[]): BiAnalysisResult {
  const balances = new Map<string, { borc: number; alacak: number }>();
  for (const m of movements) {
    const entry = balances.get(m.cariId) || { borc: 0, alacak: 0 };
    if (m.direction === 'B') entry.borc += Number(m.amount || 0);
    else entry.alacak += Number(m.amount || 0);
    balances.set(m.cariId, entry);
  }

  const ranked = cariler
    .map(c => {
      const b = balances.get(c.id) || { borc: 0, alacak: 0 };
      return { name: c.name, borc: b.borc, alacak: b.alacak, net: b.borc - b.alacak };
    })
    .filter(x => x.borc > 0 || x.alacak > 0)
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

  const totalBorc = ranked.reduce((s, r) => s + r.borc, 0);
  const totalAlacak = ranked.reduce((s, r) => s + r.alacak, 0);
  const top = ranked.slice(0, 7);

  return {
    content: `${cariler.length} cari kart ve ${movements.length} hareket satırı üzerinden bakiye hesaplandı. Toplam borç ${fmtNum(totalBorc)} ₺, toplam alacak ${fmtNum(totalAlacak)} ₺, net bakiye ${fmtNum(totalBorc - totalAlacak)} ₺.`,
    steps: [
      { index: 1, toolName: 'get_account_transactions', label: 'Cari hesap hareketleri okundu', status: 'done', durationMs: 13 },
      { index: 2, toolName: 'get_account_balance', label: 'Borç, alacak ve net bakiyeler hesaplandı', status: 'done', durationMs: 10 }
    ],
    kpis: [
      { label: 'Toplam Borç', value: `${fmtNum(totalBorc)} ₺`, tone: 'danger' },
      { label: 'Toplam Alacak', value: `${fmtNum(totalAlacak)} ₺`, tone: 'positive' },
      { label: 'Hareketli Cari', value: fmtNum(ranked.length), tone: 'neutral' }
    ],
    table: {
      title: 'En Yüksek Cari Bakiyeleri',
      columns: ['Cari Ünvanı', 'Borç (₺)', 'Alacak (₺)', 'Net Bakiye (₺)'],
      numericCols: [1, 2, 3],
      rows: top.map(x => [x.name, fmtNum(x.borc), fmtNum(x.alacak), fmtNum(x.net)])
    },
    chart: top.length > 0 ? {
      title: 'Cari Net Bakiye Dağılımı (Mutlak ₺)',
      type: 'bar',
      labels: top.slice(0, 6).map(x => x.name.slice(0, 16)),
      datasetLabel: 'Net Bakiye (₺)',
      values: top.slice(0, 6).map(x => Math.round(Math.abs(x.net))),
      colors: top.slice(0, 6).map(x => (x.net >= 0 ? '#d97706' : '#16a34a'))
    } : undefined,
    citations: ['Firestore: cariler', 'Firestore: cariHareketleri']
  };
}
