import type { Cari, StokKarti } from '../../models';
import {
  type BulkCariInput,
  type BulkImportFeedback,
  type BulkImportResult,
  type BulkImportType,
  type BulkStockInput,
  parseBulkCsvTable,
  upsertCariRecords,
  upsertStockRecords
} from './bulk-import-helpers.utils';
import { previewStockCsvImport } from '../domain/csv-import-review.utils';
import type { NumberLocalePolicy } from '../domain/currency.utils';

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
  existingCariler: Cari[],
  numberPolicy: NumberLocalePolicy = 'auto'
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
      const preview = previewStockCsvImport(headers, rows, numberPolicy);
      if (!preview.canCommitDirectly) {
        return {
          stockPreview: preview,
          feedback: {
            success: false,
            message: `Sayı biçimi incelemesi gerekli: ${preview.reviewRows.length} belirsiz, ${preview.rejectedRows.length} geçersiz satır tespit edildi. Açık sayı politikası (TR/EN) seçin veya satırları düzeltin.`,
            addedCount: 0,
            updatedCount: 0,
            progress: 0,
            reviewRequiredCount: preview.reviewRows.length,
            rejectedCount: preview.rejectedRows.length
          }
        };
      }
      const readyInputs: BulkStockInput[] = preview.readyRows.map(r => r.data!);
      const result = upsertStockRecords(existingStocks, readyInputs, true);
      return {
        stocks: result.stocks,
        stockPreview: preview,
        feedback: buildSuccessFeedback(result.addedCount, result.updatedCount)
      };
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
