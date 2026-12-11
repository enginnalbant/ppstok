import type { JobShipment } from '../../models';
import { cleanCorruptedTurkishText } from './turkish-text.utils';
import { wasmDetectCsvDelimiter } from '../wasm/wasm-engine';
import { wasmClassifyShipmentStatus, wasmIsInternationalAddress } from '../wasm/wasm-text';

export interface ShipmentCsvParseResult {
  parsedRecords: JobShipment[];
  newRecords: JobShipment[];
  duplicateRecords: JobShipment[];
  missingRecords: JobShipment[];
}

const INTERNATIONAL_KEYWORDS = [
  'yurtdışı', 'yurtdisi', 'export', 'gümrük', 'gumruk', 'almanya', 'germany', 'deutschland',
  'usa', 'america', 'ingiltere', 'england', 'uk', 'fransa', 'france', 'italya', 'italy',
  'ispanya', 'spain', 'hollanda', 'netherlands', 'belçika', 'belgium', 'isveç', 'sweden',
  'norveç', 'norway', 'rusya', 'russia', 'azerbaycan', 'azerbaijan', 'ırak', 'iraq',
  'dubai', 'uae', 'suudi', 'saudi', 'katar', 'qatar', 'kuveyt', 'kuwait'
];

export function isInternationalShipment(shipment: JobShipment): boolean {
  if (shipment.isInternational !== undefined) {
    return shipment.isInternational;
  }
  const rawAddr = shipment.sevkiyatAdresi || shipment.destination || shipment.faturaAdresi || '';
  if (!rawAddr) return false;
  const wasmResult = wasmIsInternationalAddress(rawAddr);
  if (wasmResult !== null) return wasmResult;
  const address = rawAddr.toLowerCase();
  return INTERNATIONAL_KEYWORDS.some(word => address.includes(word));
}

function mapDeliveryStatus(raw: string): 'Açık' | 'Hazırlanıyor' | 'Sevk Edildi' | 'Teslim Edildi' {
  const wasmStatus = wasmClassifyShipmentStatus(raw);
  if (wasmStatus !== null) return wasmStatus;
  const lowerRaw = raw.toLowerCase();
  if (lowerRaw.includes('haz') || lowerRaw.includes('hazır') || lowerRaw.includes('hazir')) return 'Hazırlanıyor';
  if (lowerRaw.includes('sevk') || lowerRaw.includes('yolda')) return 'Sevk Edildi';
  if (lowerRaw.includes('teslim') || lowerRaw.includes('bitti') || lowerRaw.includes('tamam')) return 'Teslim Edildi';
  return 'Açık';
}

function detectHeaderIndex(lines: string[]): number {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].toLowerCase();
    if (line.includes('id;') || line.includes('fatura') || line.includes('sevkiyat')) {
      return i;
    }
  }
  if (lines[0] && lines[0].includes('Port Pilates')) {
    return 1;
  }
  return 0;
}

export function parseShipmentCsvPreview(
  csvText: string,
  existingShipments: JobShipment[],
  isInternationalFn: (shipment: JobShipment) => boolean = isInternationalShipment
): ShipmentCsvParseResult {
  if (!csvText) {
    return { parsedRecords: [], newRecords: [], duplicateRecords: [], missingRecords: [] };
  }

  const cleanedText = cleanCorruptedTurkishText(csvText);
  const lines = cleanedText.split(/\r?\n/);
  const parsedRecords: JobShipment[] = [];
  const headerIndex = detectHeaderIndex(lines);
  const delimiterSample = lines.slice(headerIndex, headerIndex + 5).join('\n');
  const delimiter = wasmDetectCsvDelimiter(delimiterSample) ?? ';';

  for (let i = headerIndex + 1; i < lines.length; i++) {
    const rowText = lines[i].trim();
    if (!rowText) continue;

    const columns = rowText.split(delimiter);
    if (columns.length < 2) continue;

    const id = columns[0] ? columns[0].trim() : '';
    const faturaAdresi = columns[1] ? columns[1].trim() : '';
    const sevkiyatAdresi = columns[2] ? columns[2].trim() : '';
    const person = columns[3] ? columns[3].trim() : '';
    const createdAt = columns[4] ? columns[4].trim() : '';
    const total = columns[5] ? columns[5].trim() : '';
    const orderStatus = columns[6] ? columns[6].trim() : '';
    const customerApproval = columns[7] ? columns[7].trim() : '';
    const paymentStatus = columns[8] ? columns[8].trim() : '';
    const adminApproval = columns[9] ? columns[9].trim() : '';
    const deliveryStatusRaw = columns[10] ? columns[10].trim() : '';

    if (!deliveryStatusRaw) continue;

    const status = mapDeliveryStatus(deliveryStatusRaw);
    const trackingNo = `SV-EXP-${id || Math.floor(100 + Math.random() * 900)}`;

    parsedRecords.push({
      id: id ? `exp_${id}` : `exp_${Date.now()}_${Math.random()}`,
      trackingNo,
      carrierName: paymentStatus || 'Belirtilmedi',
      driverName: person || 'Belirtilmedi',
      driverPhone: '',
      plateNo: adminApproval || '',
      origin: 'Port Pilates Fabrika (Merkez)',
      destination: sevkiyatAdresi || faturaAdresi || 'Alıcı Adresi',
      cargoDetails: `Fatura Adresi: ${faturaAdresi} | Tutar: ${total}`,
      estimatedDeliveryDate: createdAt ? createdAt.split(' ')[0] : new Date().toISOString().split('T')[0],
      status,
      notes: `Kişi: ${person}\nOluşturulma: ${createdAt}\nÖdeme: ${paymentStatus}\nMüşteri Onayı: ${customerApproval}\nYönetici Onayı: ${adminApproval}`,
      faturaAdresi,
      sevkiyatAdresi,
      person,
      createdAt,
      total,
      orderStatus,
      customerApproval,
      paymentStatus,
      adminApproval,
      isExcelImport: true
    });
  }

  const existingIds = new Set(existingShipments.map(s => s.id));
  const newRecords: JobShipment[] = [];
  const duplicateRecords: JobShipment[] = [];

  for (const item of parsedRecords) {
    item.isInternational = isInternationalFn(item);
    if (existingIds.has(item.id)) {
      duplicateRecords.push(item);
    } else {
      newRecords.push(item);
    }
  }

  const newlyUploadedIds = new Set(parsedRecords.map(item => item.id));
  const missingRecords = existingShipments.filter(
    s => s.isExcelImport && !newlyUploadedIds.has(s.id) && s.status !== 'Teslim Edildi' && s.status !== 'İptal Edildi'
  );

  return { parsedRecords, newRecords, duplicateRecords, missingRecords };
}
