import * as XLSX from 'xlsx';
import type { StokHareketi, StokKarti, StokSayimRapor } from '../../../models';
import { parseSafeNumber } from '../../../core/domain/currency.utils';

export interface BulkCountPreviewRow {
  productCode: string;
  oldQty: number;
  newQty: number;
}

export interface BulkCountCommitPayload {
  updatedStocks: StokKarti[];
  movements: StokHareketi[];
  report: StokSayimRapor | null;
}

export function parseBulkCountWorkbook(
  data: Uint8Array,
  getStockBalance: (productCode: string) => number
): BulkCountPreviewRow[] {
  const workbook = XLSX.read(data, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const json: Record<string, unknown>[] = XLSX.utils.sheet_to_json(worksheet);

  return json
    .map(row => {
      const productCode = String(row['Ürün Kodu'] || row['Product Code'] || row['KOD'] || '').trim();
      const rawQty = row['Yeni Miktar'] ?? row['New Quantity'] ?? row['Miktar'];
      const newQty = parseSafeNumber(rawQty, NaN);
      const oldQty = getStockBalance(productCode);
      return { productCode, oldQty, newQty };
    })
    .filter(r => r.productCode && Number.isFinite(r.newQty) && r.newQty >= 0);
}

export function buildBulkCountCommitPayload(
  items: BulkCountPreviewRow[],
  stokKartlari: StokKarti[],
  todayIso: string
): BulkCountCommitPayload {
  const movements: StokHareketi[] = [];
  const updatedStocks: StokKarti[] = [];
  const reportItems: StokSayimRapor['items'] = [];

  for (const item of items) {
    const diff = item.newQty - item.oldQty;
    const st = stokKartlari.find(s => s.productCode === item.productCode);
    if (!st) continue;

    reportItems.push({
      id: st.id,
      productCode: item.productCode,
      productName: st.productName,
      previousQty: item.oldQty,
      newQty: item.newQty
    });

    if (diff === 0) continue;

    updatedStocks.push({ ...st, initialQty: item.newQty });
    movements.push({
      id: 'sh_' + Date.now() + '_' + Math.random().toString(36).substring(2, 11),
      date: todayIso,
      fisNo: 'SAYIM-' + Math.floor(10000 + Math.random() * 90000),
      type: diff > 0 ? 'Giriş' : 'Çıkış',
      productCode: item.productCode,
      productName: st.productName,
      quantity: Math.abs(diff),
      location: 'Merkez Depo (Sayım)',
      personel: 'Sistem / Toplu Sayım',
      notes: `Toplu sayım farkı işlendi. Eski: ${item.oldQty}, Yeni: ${item.newQty}`
    });
  }

  const report: StokSayimRapor | null =
    reportItems.length > 0
      ? {
          id: 'sr_' + Date.now(),
          date: todayIso,
          items: reportItems,
          notes: `Toplu Sayım (${reportItems.length} kalem)`
        }
      : null;

  return { updatedStocks, movements, report };
}
