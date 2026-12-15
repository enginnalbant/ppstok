import type {
  BarcodeEntityType,
  InventoryBarcodePayload,
  StockItem,
  StockLocation,
  StokKarti
} from '../../../models';
import { barcodesMatchNormalized } from './barcode-normalize.utils';

export interface BarcodeResolutionResult {
  matched: boolean;
  payload: InventoryBarcodePayload;
  part?: StokKarti;
  location?: StockLocation;
  stockItem?: StockItem;
  suggestedAction: 'receive_or_issue' | 'inspect_location' | 'transfer_item' | 'none';
  summary: string;
}

export interface BarcodeSvgBar {
  x: number;
  width: number;
}

/**
 * Encodes an InvenTree-compatible short internal barcode: e.g. INV-PA-ST-101 or INV-SL-WH1-A1.
 */
export function encodeShortBarcode(
  prefix: string,
  entityType: BarcodeEntityType,
  entityId: string
): string {
  const cleanPrefix = (prefix || 'INV-').trim().toUpperCase();
  const cleanId = entityId.trim().replace(/\s+/g, '-');
  return `${cleanPrefix}${entityType}-${cleanId}`;
}

export function decodeBarcode(rawInput: string, prefix = 'INV-'): InventoryBarcodePayload {
  const raw = (rawInput || '').trim();
  const cleanPrefix = (prefix || 'INV-').trim().toUpperCase();

  // 1. InvenTree Short Format: INV-<TYPE>-<ID>
  if (raw.toUpperCase().startsWith(cleanPrefix)) {
    const rest = raw.slice(cleanPrefix.length);
    const m = /^([A-Z]{2})[-:]?(.+)$/.exec(rest.toUpperCase());
    if (m && ['PA', 'SL', 'SI', 'SP', 'PO'].includes(m[1])) {
      return {
        raw,
        format: 'short',
        entityType: m[1] as BarcodeEntityType,
        entityId: raw.slice(cleanPrefix.length + 2).replace(/^[-:]/, '').trim()
      };
    }
  }

  // 2. InvenTree JSON Format: {"part": "ST-101"} or {"stocklocation": "loc_1"}
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as Record<string, string | number>;
      if (parsed['part']) return { raw, format: 'json', entityType: 'PA', entityId: String(parsed['part']) };
      if (parsed['stocklocation']) return { raw, format: 'json', entityType: 'SL', entityId: String(parsed['stocklocation']) };
      if (parsed['stockitem']) return { raw, format: 'json', entityType: 'SI', entityId: String(parsed['stockitem']) };
      if (parsed['supplierpart']) return { raw, format: 'json', entityType: 'SP', entityId: String(parsed['supplierpart']) };
      if (parsed['purchaseorder']) return { raw, format: 'json', entityType: 'PO', entityId: String(parsed['purchaseorder']) };
    } catch {
      // Fall through to external barcode
    }
  }

  return { raw, format: 'external', entityType: 'UNKNOWN', entityId: raw };
}

export function resolveScannedBarcode(
  rawInput: string,
  parts: StokKarti[],
  locations: StockLocation[],
  stockItems: StockItem[],
  prefix = 'INV-'
): BarcodeResolutionResult {
  const payload = decodeBarcode(rawInput, prefix);
  const needle = payload.entityId.toLowerCase();

  if (payload.entityType === 'SL') {
    const loc = locations.find(
      l => l.id.toLowerCase() === needle || l.code.toLowerCase() === needle || l.barcode?.toLowerCase() === payload.raw.toLowerCase()
    );
    if (loc) {
      return {
        matched: true,
        payload,
        location: loc,
        suggestedAction: 'inspect_location',
        summary: `Lokasyon tanındı: ${loc.pathString} (${loc.code})`
      };
    }
  }

  if (payload.entityType === 'SI') {
    const item = stockItems.find(
      si => si.id.toLowerCase() === needle || si.productCode.toLowerCase() === needle || si.barcode?.toLowerCase() === payload.raw.toLowerCase()
    );
    if (item) {
      return {
        matched: true,
        payload,
        stockItem: item,
        suggestedAction: 'transfer_item',
        summary: `Stok kalemi tanındı: ${item.productCode} (${item.quantity} adet)`
      };
    }
  }

  const byCode = parts.find(
    p => p.productCode.toLowerCase() === needle || p.sku?.toLowerCase() === needle
  );
  if (byCode) {
    return {
      matched: true,
      payload,
      part: byCode,
      suggestedAction: 'receive_or_issue',
      summary: `Ürün kodu ile tanındı: ${byCode.productCode} — ${byCode.productName} (Mevcut: ${byCode.initialQty} ${byCode.unit})`
    };
  }

  const byBarcode = parts.find(
    p => barcodesMatchNormalized(p.barcode, payload.raw) || barcodesMatchNormalized(p.barcode, needle) || p.id.toLowerCase() === needle
  );
  if (byBarcode) {
    return {
      matched: true,
      payload,
      part: byBarcode,
      suggestedAction: 'receive_or_issue',
      summary: `Barkod ile tanındı: ${byBarcode.productCode} — ${byBarcode.productName} (Mevcut: ${byBarcode.initialQty} ${byBarcode.unit})`
    };
  }

  return {
    matched: false,
    payload,
    suggestedAction: 'none',
    summary: `Ürün kodu veya barkod eşleşmesi bulunamadı: ${payload.raw}`
  };
}

export function generateBarcodeSvgBars(value: string): { bars: BarcodeSvgBar[]; totalWidth: number } {
  const text = (value || 'INV-000').trim();
  const bars: BarcodeSvgBar[] = [];
  let x = 8;
  // Start guard
  bars.push({ x, width: 2 }, { x: x + 4, width: 1 }, { x: x + 7, width: 2 });
  x += 12;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    for (let bit = 0; bit < 4; bit++) {
      const w = ((code >> bit) & 1) ? 3 : 1.5;
      bars.push({ x, width: w });
      x += w + (((code >> (bit + 2)) & 1) ? 2 : 1.5);
    }
  }
  bars.push({ x, width: 2 }, { x: x + 4, width: 1 }, { x: x + 7, width: 2 });
  return { bars, totalWidth: Math.ceil(x + 16) };
}
