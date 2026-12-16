/**
 * Pure Stock Entry Report Builder ("Stok Giriş Raporu") & Excel/CSV Formatter.
 * Reconciles StockReceipts + legacy StokHareketi (type === 'Giriş') without double-counting.
 */
import type { StockReceipt, StokHareketi, StokKarti } from '../../../models';

export type EntryReportRange = 'today' | '7d' | '30d' | 'all';

export interface StockEntryProductSummaryRow {
  readonly productCode: string; readonly productName: string; readonly barcode: string; readonly unit: string;
  readonly entryCount: number; readonly totalEnteredQty: number; readonly currentStock: number;
  readonly lastReceiptNo: string; readonly lastEntryDate: string;
}

export interface StockEntryDetailLine {
  readonly id: string; readonly receiptNumber: string; readonly date: string; readonly productCode: string;
  readonly productName: string; readonly enteredQty: number; readonly previousBalance: number | null;
  readonly resultingBalance: number | null; readonly unit: string; readonly operator: string; readonly notes: string;
}

export interface StockEntryReport {
  readonly generatedAt: string; readonly range: EntryReportRange; readonly rangeLabel: string;
  readonly totalReceiptCount: number; readonly uniqueProductCount: number;
  readonly totalEnteredQty: number; readonly totalCurrentLiveStock: number;
  readonly productRows: readonly StockEntryProductSummaryRow[];
  readonly entryLines: readonly StockEntryDetailLine[];
}

const RANGE_LABELS: Record<EntryReportRange, string> = { today: 'Bugün', '7d': 'Son 7 Gün', '30d': 'Son 30 Gün', all: 'Tüm Girişler' };

function isInRange(dateIso: string, range: EntryReportRange, nowMs: number): boolean {
  if (range === 'all') return true;
  const d = (dateIso || '').slice(0, 10);
  if (range === 'today') return d === new Date(nowMs).toISOString().slice(0, 10);
  const ts = Date.parse(dateIso) || Date.parse(`${d}T12:00:00Z`) || 0;
  return ts >= nowMs - (range === '7d' ? 7 : 30) * 86_400_000;
}

export function buildStockEntryReport(
  receipts: readonly StockReceipt[],
  movements: readonly StokHareketi[],
  liveParts: readonly StokKarti[],
  range: EntryReportRange = 'all',
  nowMs = Date.now()
): StockEntryReport {
  const partByCode = new Map(liveParts.map(p => [p.productCode.trim().toUpperCase(), p]));
  const entryLines: StockEntryDetailLine[] = [];
  const seenKeys = new Set<string>();
  const receiptNos = new Set<string>();

  for (const r of receipts) {
    if (r.movementType !== 'Giriş' || r.status === 'REVERSED' || !isInRange(r.transactionDate || r.createdAt, range, nowMs)) continue;
    receiptNos.add(r.receiptNumber);
    const dateStr = (r.transactionDate || r.createdAt || '').slice(0, 16).replace('T', ' ');
    for (const line of r.lines || []) {
      seenKeys.add(`${r.receiptNumber}::${line.productCode.trim().toUpperCase()}::${line.quantity}`);
      entryLines.push({
        id: line.id, receiptNumber: r.receiptNumber, date: dateStr, productCode: line.productCode, productName: line.productName,
        enteredQty: Number(line.quantity) || 0, previousBalance: Number.isFinite(line.previousBalance) ? line.previousBalance : null,
        resultingBalance: Number.isFinite(line.resultingBalance) ? line.resultingBalance : null,
        unit: line.unit || 'Adet', operator: r.createdBy || 'Operatör', notes: r.description || 'Stok Girişi',
      });
    }
  }

  for (const m of movements) {
    if (m.type !== 'Giriş' || m.status === 'REVERSED' || !isInRange(m.transactionAt || m.date, range, nowMs)) continue;
    const ref = m.fisNo || m.id;
    const dedupKey = `${ref}::${m.productCode.trim().toUpperCase()}::${m.quantity}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey); receiptNos.add(ref);
    entryLines.push({
      id: m.id, receiptNumber: ref, date: (m.transactionAt || m.date || '').slice(0, 16).replace('T', ' '),
      productCode: m.productCode, productName: m.productName, enteredQty: Number(m.quantity) || 0,
      previousBalance: typeof m.previousQty === 'number' ? m.previousQty : null,
      resultingBalance: typeof m.resultingQty === 'number' ? m.resultingQty : null,
      unit: m.unit || 'Adet', operator: m.personel || 'Operatör', notes: m.notes || 'Stok Girişi',
    });
  }

  entryLines.sort((a, b) => b.date.localeCompare(a.date));
  const byProduct = new Map<string, StockEntryProductSummaryRow>();
  for (const line of entryLines) {
    const key = line.productCode.trim().toUpperCase();
    const card = partByCode.get(key);
    const prev = byProduct.get(key);
    if (!prev) {
      byProduct.set(key, {
        productCode: line.productCode, productName: card?.productName || line.productName, barcode: card?.barcode || '-',
        unit: card?.unit || line.unit || 'Adet', entryCount: 1, totalEnteredQty: line.enteredQty,
        currentStock: card ? Number(card.initialQty) || 0 : (line.resultingBalance ?? line.enteredQty),
        lastReceiptNo: line.receiptNumber, lastEntryDate: line.date,
      });
    } else {
      byProduct.set(key, { ...prev, entryCount: prev.entryCount + 1, totalEnteredQty: prev.totalEnteredQty + line.enteredQty });
    }
  }

  const productRows = [...byProduct.values()].sort((a, b) => a.productCode.localeCompare(b.productCode, 'tr'));
  return {
    generatedAt: new Date(nowMs).toISOString(), range, rangeLabel: RANGE_LABELS[range],
    totalReceiptCount: receiptNos.size, uniqueProductCount: productRows.length,
    totalEnteredQty: productRows.reduce((s, r) => s + r.totalEnteredQty, 0),
    totalCurrentLiveStock: productRows.reduce((s, r) => s + r.currentStock, 0),
    productRows, entryLines,
  };
}

const escCsv = (v: unknown): string => `"${String(v ?? '').replace(/"/g, '""')}"`;

export function buildStockEntryReportCsv(report: StockEntryReport): string {
  const rows: string[] = [
    [escCsv('STOK GİRİŞ RAPORU'), escCsv(report.rangeLabel), escCsv(report.generatedAt.slice(0, 16).replace('T', ' '))].join(';'),
    [escCsv('Toplam Fiş'), report.totalReceiptCount, escCsv('Benzersiz Stok'), report.uniqueProductCount, escCsv('Toplam Giriş Adedi'), report.totalEnteredQty].join(';'),
    '',
    ['Stok Kodu', 'Ürün Adı', 'Barkod', 'Birim', 'Giriş Sayısı', 'Toplam Giriş', 'Güncel Stok', 'Son Fiş No', 'Son Giriş Tarihi'].map(escCsv).join(';'),
    ...report.productRows.map(r => [r.productCode, r.productName, r.barcode, r.unit, r.entryCount, r.totalEnteredQty, r.currentStock, r.lastReceiptNo, r.lastEntryDate].map(escCsv).join(';')),
    '',
    ['Fiş No', 'Tarih', 'Stok Kodu', 'Ürün Adı', 'Giriş Adedi', 'Önceki', 'Sonuç', 'Operatör', 'Açıklama'].map(escCsv).join(';'),
    ...report.entryLines.map(l => [l.receiptNumber, l.date, l.productCode, l.productName, l.enteredQty, l.previousBalance ?? '-', l.resultingBalance ?? '-', l.operator, l.notes].map(escCsv).join(';')),
  ];
  return '\uFEFF' + rows.join('\n');
}
