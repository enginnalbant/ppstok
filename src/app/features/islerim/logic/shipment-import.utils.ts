import { JobShipment } from '../../../models';
import { cleanCorruptedTurkishText } from '../../../core/import-export/turkish-text.utils';

export interface ShipmentFormValues {
  carrierName: string;
  driverName: string;
  driverPhone: string;
  plateNo: string;
  origin: string;
  destination: string;
  cargoDetails: string;
  estimatedDeliveryDate: string;
  actualDeliveryDate: string;
  isInternational: boolean;
  notes: string;
}

export function decodeCsvArrayBuffer(arrayBuffer: ArrayBuffer): string {
  let text = '';
  try {
    const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
    text = utf8Decoder.decode(new Uint8Array(arrayBuffer));
  } catch {
    const winDecoder = new TextDecoder('windows-1254');
    text = winDecoder.decode(new Uint8Array(arrayBuffer));
  }

  if (text.includes('\uFFFD')) {
    try {
      const winDecoder = new TextDecoder('windows-1254');
      text = winDecoder.decode(new Uint8Array(arrayBuffer));
    } catch {
      // Keep decoded text if windows-1254 decoder is unavailable.
    }
  }

  return cleanCorruptedTurkishText(text);
}

export function buildUpdatedShipment(editItem: JobShipment, form: ShipmentFormValues): JobShipment {
  return {
    ...editItem,
    carrierName: form.carrierName.trim(),
    driverName: form.driverName.trim(),
    driverPhone: form.driverPhone.trim(),
    plateNo: form.plateNo.trim().toUpperCase(),
    origin: form.origin.trim(),
    destination: form.destination.trim(),
    cargoDetails: form.cargoDetails.trim(),
    estimatedDeliveryDate: form.estimatedDeliveryDate,
    actualDeliveryDate: form.actualDeliveryDate || undefined,
    isInternational: form.isInternational,
    notes: form.notes.trim()
  };
}

export function buildNewShipment(form: ShipmentFormValues): JobShipment {
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  const trackingNo = `SV-${new Date().getFullYear()}-${randomNum}`;
  const rightNow = new Date();
  const createdAtStr =
    rightNow.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-') +
    ' ' +
    rightNow.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

  return {
    id: 'sh_' + Date.now(),
    trackingNo,
    carrierName: form.carrierName.trim(),
    driverName: form.driverName.trim(),
    driverPhone: form.driverPhone.trim(),
    plateNo: form.plateNo.trim().toUpperCase(),
    origin: form.origin.trim(),
    destination: form.destination.trim(),
    cargoDetails: form.cargoDetails.trim(),
    estimatedDeliveryDate: form.estimatedDeliveryDate,
    createdAt: createdAtStr,
    status: 'Yolda',
    isInternational: form.isInternational,
    notes: form.notes.trim()
  };
}

export function mergeShipmentImport(
  existing: JobShipment[],
  newRecords: JobShipment[],
  duplicateRecords: JobShipment[]
): JobShipment[] {
  const duplicateMap = new Map(duplicateRecords.map(d => [d.id, d]));
  const updatedPrev = existing.map(s => {
    const csvMatch = duplicateMap.get(s.id);
    if (!csvMatch) return s;
    return {
      ...s,
      status: csvMatch.status,
      actualDeliveryDate:
        csvMatch.status === 'Teslim Edildi' ? s.actualDeliveryDate || csvMatch.actualDeliveryDate : s.actualDeliveryDate,
      carrierName: csvMatch.carrierName || s.carrierName,
      notes: csvMatch.notes || s.notes,
      isInternational: s.isInternational !== undefined ? s.isInternational : csvMatch.isInternational,
      checkedCheckpoints: s.checkedCheckpoints || csvMatch.checkedCheckpoints
    };
  });

  const existingIds = new Set(updatedPrev.map(s => s.id));
  const onlyNews = newRecords.filter(n => !existingIds.has(n.id));
  return [...onlyNews, ...updatedPrev];
}
