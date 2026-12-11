import type { StokHareketi, StokKarti, StokSayimRapor } from '../../../models';
import { classifyPiProduct, createDefaultPiCategories } from '../../../core/domain/product-intelligence';
import type { StockWizardParsedItem } from '../../../core/import-export/stock-wizard-analyzer.utils';

export interface StockWizardSaveStep {
  updatedCard: StokKarti;
  movement: StokHareketi | null;
  isNew: boolean;
}

export interface StockWizardSavePlan {
  steps: StockWizardSaveStep[];
  updatedCount: number;
  createdCount: number;
  report: StokSayimRapor;
}

export interface StockWizardSaveOptions {
  createMissing?: boolean;
}

function buildNewCardFromParsedItem(item: StockWizardParsedItem, todayStr: string, userNotes: string): StokKarti {
  const cleanCode = (item.productCode || '').trim() || `STK-${Math.floor(10000 + Math.random() * 90000)}`;
  const cleanName = (item.productName || '').trim() || cleanCode;
  const suggestion = classifyPiProduct({ productId: cleanCode, productName: cleanName, sku: cleanCode }, createDefaultPiCategories());
  const autoCategory = suggestion.decision === 'AUTO_APPROVAL_ELIGIBLE' && !suggestion.conflictDetected ? (suggestion.proposedCategory ?? undefined) : undefined;
  const notes = userNotes
    ? `[Sihirbaz Yeni Stok Kaydı ${todayStr}]: ${userNotes}`
    : `[Sihirbaz Yeni Stok Kaydı ${todayStr}]: Toplu içe aktarma ile eklendi.`;
  return {
    id: 'stk_wiz_' + Math.random().toString(36).substring(2, 11),
    productCode: cleanCode,
    productName: cleanName,
    category: autoCategory,
    barcode: item.barcode && item.barcode !== '-' ? item.barcode : undefined,
    unit: item.unit || 'Adet',
    safetyStock: 0,
    initialQty: item.newQty,
    notes
  };
}

function buildWizardMovement(card: StokKarti, delta: number, todayStr: string, personel: string, notes: string): StokHareketi {
  return {
    id: 'stkmov_wiz_' + Math.random().toString(36).substring(2, 11),
    date: todayStr,
    fisNo: 'STK-SAYIM-' + todayStr.replace(/-/g, ''),
    type: delta >= 0 ? 'Giriş' : 'Çıkış',
    productCode: card.productCode,
    productName: card.productName,
    quantity: Math.abs(delta),
    location: 'Ana Depo',
    personel,
    notes
  };
}

export function buildStockWizardSavePlan(
  items: StockWizardParsedItem[],
  todayStr: string,
  personnel: string,
  userNotes: string,
  totalDelta: number,
  options: StockWizardSaveOptions = {}
): StockWizardSavePlan {
  const createMissing = Boolean(options.createMissing);
  const steps: StockWizardSaveStep[] = [];
  let updatedCount = 0;
  let createdCount = 0;

  for (const item of items) {
    if (item.found && item.card) {
      const baseCard = item.card;
      const codeUpdated = Boolean(item.shouldUpdateCode && item.newProductCode);
      const finalCode = codeUpdated ? item.newProductCode : item.productCode;
      let finalNotes = baseCard.notes || '';
      if (codeUpdated) {
        finalNotes = `${finalNotes}\n[Sihirbaz Stok Kodu Güncellemesi ${todayStr}]: Stok kodu "${item.productCode}" -> "${item.newProductCode}".`.trim();
      }
      const updatedCard: StokKarti = {
        ...baseCard,
        productCode: finalCode,
        initialQty: item.newQty,
        notes: userNotes ? `${finalNotes}\n[Sihirbaz Güncellemesi ${todayStr}]: ${userNotes}`.trim() : finalNotes
      };
      let movement: StokHareketi | null = null;
      if (item.delta !== 0 || codeUpdated) {
        let actionNotes = `Sihirbaz Stok Sayım Ayarlaması. Eski: ${item.currentQty} -> Yeni: ${item.newQty}.`;
        if (codeUpdated) actionNotes += ` Kod: "${item.productCode}" -> "${item.newProductCode}".`;
        if (userNotes) actionNotes += ` Not: ${userNotes}`;
        movement = buildWizardMovement(updatedCard, item.delta, todayStr, personnel, actionNotes);
      }
      steps.push({ updatedCard, movement, isNew: false });
      updatedCount++;
    } else if (createMissing && item.isNewRecord && item.selectedToAdd !== false) {
      const newCard = buildNewCardFromParsedItem(item, todayStr, userNotes);
      const movement = item.newQty !== 0
        ? buildWizardMovement(newCard, item.newQty, todayStr, personnel, `Sihirbaz Yeni Stok Açılışı (Ana Depo: ${item.newQty}).${userNotes ? ` Not: ${userNotes}` : ''}`)
        : null;
      steps.push({ updatedCard: newCard, movement, isNew: true });
      createdCount++;
    }
  }

  const report: StokSayimRapor = {
    id: 'rpt_wiz_' + Math.random().toString(36).substring(2, 11),
    date: todayStr,
    items: steps.map(step => ({
      id: step.updatedCard.id,
      productCode: step.updatedCard.productCode,
      productName: step.updatedCard.productName,
      previousQty: step.isNew ? 0 : (items.find(i => i.id === step.updatedCard.id)?.currentQty ?? 0),
      newQty: step.updatedCard.initialQty || 0
    })),
    notes: `Toplu Stok Güncelleme Raporu - ${personnel}. Güncellenen: ${updatedCount}, Yeni: ${createdCount}. Not: ${userNotes || 'Belirtilmedi'}. Toplam Değişim (Delta): ${totalDelta}`
  };

  return { steps, updatedCount, createdCount, report };
}

export function downloadWizardCsvReport(items: StockWizardParsedItem[]): void {
  if (items.length === 0) return;
  let csv = '\uFEFFDurum;Stok Kodu;Stok Adı;Barkod;Birim;Eski Miktar;Yeni Miktar;Fark (Delta)\r\n';
  items.forEach(item => {
    const status = item.found ? 'Eşleşti' : item.isNewRecord ? 'Yeni Kayıt' : 'Bulunamadı';
    csv += `${status};${item.productCode || ''};${(item.productName || '').replace(/;/g, ',')};${item.barcode || ''};${item.unit || 'Adet'};${item.currentQty};${item.newQty};${item.delta}\r\n`;
  });
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `Stok_Guncelleme_Raporu_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function decodeWizardTextBuffer(arrayBuffer: ArrayBuffer): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(arrayBuffer)); }
  catch { return new TextDecoder('windows-1254').decode(new Uint8Array(arrayBuffer)); }
}

export function buildQuickWizardMovement(
  product: StokKarti, type: 'Giriş' | 'Çıkış', qty: number, date: string, location: string, personel: string, notes: string
): StokHareketi {
  return {
    id: 'sh_' + Date.now().toString(), date, fisNo: 'WIZ-' + Math.floor(1000 + Math.random() * 9000),
    type, productCode: product.productCode, productName: product.productName, quantity: qty, location, personel, notes
  };
}
