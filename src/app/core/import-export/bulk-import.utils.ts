import { Cari, StokKarti } from '../../models';
import {
  BulkCariInput,
  BulkImportFeedback,
  BulkImportResult,
  BulkImportType,
  BulkStockInput,
  parseBulkCsvTable,
  upsertCariRecords,
  upsertStockRecords
} from './bulk-import-helpers.utils';
import { parseSafeNumber } from '../domain/currency.utils';

export type { BulkImportFeedback, BulkImportResult, BulkImportType };

function buildSuccessFeedback(addedCount: number, updatedCount: number): BulkImportFeedback {
  return {
    success: true,
    message: `${addedCount} adet yeni kayıt başarıyla eklendi, ${updatedCount} var olan kayıt güncellendi!`,
    addedCount,
    updatedCount,
    progress: 100
  };
}

function parseStockCsvRecords(headers: string[], rows: string[][]): BulkStockInput[] {
  const lowerHeaders = headers.map(h => h.toLowerCase());
  const nameIdx = lowerHeaders.findIndex(
    h => h.includes('name') || h.includes('tanim') || h.includes('ürün_adi') || h.includes('urunadi') || h.includes('baslik')
  );
  const codeIdx = lowerHeaders.findIndex(h => h.includes('code') || h.includes('kod'));
  const unitIdx = lowerHeaders.findIndex(h => h.includes('unit') || h.includes('birim'));
  const safetyIdx = lowerHeaders.findIndex(h => h.includes('safety') || h.includes('emniyet'));
  const qtyIdx = lowerHeaders.findIndex(
    h => h.includes('qty') || h.includes('miktar') || h.includes('acilis') || h.includes('initial')
  );
  const notesIdx = lowerHeaders.findIndex(h => h.includes('note') || h.includes('aciklama') || h.includes('not'));

  if (nameIdx === -1) {
    throw new Error('CSV başlıklarında ürün adı/tanımı (name veya productName) bulunamadı.');
  }

  return rows.map(cols => ({
    productCode: codeIdx !== -1 && cols[codeIdx] ? cols[codeIdx] : `STK-${Math.floor(Math.random() * 10000)}`,
    productName: cols[nameIdx] || '',
    unit: unitIdx !== -1 && cols[unitIdx] ? cols[unitIdx] : 'Adet',
    safetyStock: safetyIdx !== -1 ? parseSafeNumber(cols[safetyIdx], 0) : 0,
    initialQty: qtyIdx !== -1 ? parseSafeNumber(cols[qtyIdx], 0) : 0,
    notes: notesIdx !== -1 ? cols[notesIdx] : ''
  }));
}

function parseCariCsvRecords(headers: string[], rows: string[][]): BulkCariInput[] {
  const lowerHeaders = headers.map(h => h.toLowerCase());
  const nameIdx = lowerHeaders.findIndex(
    h => h.includes('name') || h.includes('unvan') || h.includes('isim') || h.includes('cari')
  );
  const phoneIdx = lowerHeaders.findIndex(h => h.includes('phone') || h.includes('tel') || h.includes('telefon'));
  const addressIdx = lowerHeaders.findIndex(h => h.includes('address') || h.includes('adres'));
  const taxIdx = lowerHeaders.findIndex(h => h.includes('tax') || h.includes('vkn') || h.includes('vergi'));

  if (nameIdx === -1) {
    throw new Error('CSV başlıklarında Cari Adı/Ünvanı (name veya unvan) bulunamadı.');
  }

  return rows.map(cols => ({
    name: cols[nameIdx] || '',
    phone: phoneIdx !== -1 && cols[phoneIdx] ? cols[phoneIdx] : '',
    address: addressIdx !== -1 && cols[addressIdx] ? cols[addressIdx] : '',
    taxNo: taxIdx !== -1 && cols[taxIdx] ? cols[taxIdx] : ''
  }));
}

export function processBulkImportData(
  rawInputText: string,
  type: BulkImportType,
  existingStocks: StokKarti[],
  existingCariler: Cari[]
): BulkImportResult {
  const rawInput = rawInputText.trim();
  if (!rawInput) {
    return {
      feedback: {
        success: false,
        message: 'İçe aktarılacak veri bulunamadı! Lütfen kutuya veri yapıştırın veya şablon dosyası yükleyin.',
        addedCount: 0,
        updatedCount: 0,
        progress: 0
      }
    };
  }

  try {
    if (rawInput.startsWith('[') && rawInput.endsWith(']')) {
      const jsonList: unknown = JSON.parse(rawInput);
      if (!Array.isArray(jsonList)) {
        throw new Error('JSON verisi bir liste (array) olmalıdır.');
      }

      if (type === 'stok') {
        const result = upsertStockRecords(existingStocks, jsonList as BulkStockInput[], false);
        return { stocks: result.stocks, feedback: buildSuccessFeedback(result.addedCount, result.updatedCount) };
      }

      const result = upsertCariRecords(existingCariler, jsonList as BulkCariInput[]);
      return { cariler: result.cariler, feedback: buildSuccessFeedback(result.addedCount, result.updatedCount) };
    }

    const { headers, rows } = parseBulkCsvTable(rawInput);
    if (type === 'stok') {
      const result = upsertStockRecords(existingStocks, parseStockCsvRecords(headers, rows), true);
      return { stocks: result.stocks, feedback: buildSuccessFeedback(result.addedCount, result.updatedCount) };
    }

    const result = upsertCariRecords(existingCariler, parseCariCsvRecords(headers, rows));
    return { cariler: result.cariler, feedback: buildSuccessFeedback(result.addedCount, result.updatedCount) };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      feedback: {
        success: false,
        message: `Yorumlama hatası: ${errMsg}`,
        addedCount: 0,
        updatedCount: 0,
        progress: 0
      }
    };
  }
}
