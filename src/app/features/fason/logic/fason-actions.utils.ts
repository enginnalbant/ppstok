import * as XLSX from 'xlsx';
import { StokHareketi, StokKarti, SubcontractingWork } from '../../../models';

export interface ReceiveSubcontractingPayload {
  updatedWork: SubcontractingWork;
  updatedStock: StokKarti | null;
  stockMovement: StokHareketi | null;
}

export interface ReturnStockPayload {
  updatedStock: StokKarti | null;
  stockMovement: StokHareketi;
}

export function buildReceiveSubcontractingPayload(
  workItem: SubcontractingWork,
  qty: number,
  date: string,
  notesStr: string,
  stokKartlari: StokKarti[]
): ReceiveSubcontractingPayload {
  const newReceivedQty = (workItem.receivedQty || 0) + qty;
  const isCompleted = newReceivedQty >= workItem.quantity;

  const updatedWork: SubcontractingWork = {
    ...workItem,
    status: isCompleted ? 'TESLİM ALINDI' : 'İŞLEMEDE',
    receivedQty: newReceivedQty,
    receivedDate: isCompleted ? date : workItem.receivedDate,
    notes: notesStr ? `${workItem.notes || ''}\n[Teslim Notu: ${notesStr}]`.trim() : workItem.notes
  };

  const stk = stokKartlari.find(s => s.productCode === workItem.productCode);
  if (!stk) {
    return { updatedWork, updatedStock: null, stockMovement: null };
  }

  return {
    updatedWork,
    updatedStock: { ...stk, initialQty: stk.initialQty + qty },
    stockMovement: {
      id: 'sh_rec_' + Date.now().toString(),
      date,
      fisNo: `FSN-REC-${workItem.fasonNo || 'IN'}`,
      type: 'Giriş',
      productCode: workItem.productCode,
      productName: workItem.productName,
      quantity: qty,
      location: 'Fasoncu -> Merkez Depo',
      personel: 'Fason Sevk Departmanı',
      notes: `Fason üretimi tamamlanarak teslim alındı. Fasoncu: ${workItem.subcontractorName || ''}. ${notesStr ? 'Not: ' + notesStr : ''}`
    }
  };
}

export function buildDeleteReturnStockPayload(
  workItem: SubcontractingWork,
  today: string,
  stokKartlari: StokKarti[]
): ReturnStockPayload | null {
  if (workItem.status !== 'GÖNDERİLDİ' && workItem.status !== 'İŞLEMEDE') {
    return null;
  }
  const returnQty = Math.max(0, workItem.quantity - (workItem.receivedQty || 0));
  if (returnQty <= 0) return null;

  const stk = stokKartlari.find(s => s.productCode === workItem.productCode);
  return {
    updatedStock: stk ? { ...stk, initialQty: (stk.initialQty || 0) + returnQty } : null,
    stockMovement: {
      id: 'sh_fason_del_' + Date.now(),
      date: today,
      fisNo: `FSN-IPTAL-${workItem.fasonNo || 'RET'}`,
      type: 'İade',
      productCode: workItem.productCode,
      productName: workItem.productName,
      quantity: returnQty,
      location: 'Fasoncu -> Merkez Depo',
      personel: 'Fason Yönetimi',
      notes: `Fason iş silindiği için kalan ${returnQty} adet stoğa iade edildi.`
    }
  };
}

export function buildMarkDeliveredPayload(
  w: SubcontractingWork,
  today: string,
  stokKartlari: StokKarti[]
): ReceiveSubcontractingPayload {
  const remainingQty = Math.max(0, w.quantity - (w.receivedQty || 0));
  const updatedWork: SubcontractingWork = {
    ...w,
    status: 'TESLİM ALINDI',
    receivedQty: w.quantity,
    receivedDate: today
  };

  if (remainingQty <= 0) {
    return { updatedWork, updatedStock: null, stockMovement: null };
  }

  const stk = stokKartlari.find(s => s.productCode === w.productCode);
  return {
    updatedWork,
    updatedStock: stk ? { ...stk, initialQty: (stk.initialQty || 0) + remainingQty } : null,
    stockMovement: {
      id: 'sh_fason_done_' + Date.now(),
      date: today,
      fisNo: `FSN-REC-${w.fasonNo || 'IN'}`,
      type: 'Giriş',
      productCode: w.productCode,
      productName: w.productName,
      quantity: remainingQty,
      location: 'Fasoncu -> Merkez Depo',
      personel: 'Fason Takip',
      notes: `Fason iş hızlı teslim alındı (${w.subcontractorName}).`
    }
  };
}

export function exportFasonWorksToExcel(works: SubcontractingWork[], todayIsoDate: string): void {
  const data = works.map(w => ({
    'Fason No': w.fasonNo,
    'Tedarikçi': w.subcontractorName,
    'Ürün': w.productName,
    'Kod': w.productCode,
    'Miktar': w.quantity,
    'Teslim Alınan': w.receivedQty || 0,
    'Durum': w.status,
    'Beklenen Tarih': w.expectedDate
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Fason Siparişleri');
  XLSX.writeFile(wb, `Fason_Siparisleri_${todayIsoDate}.xlsx`);
}
