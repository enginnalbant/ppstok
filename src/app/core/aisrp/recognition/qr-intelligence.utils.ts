import type { QrIntelligenceResult, QrPayloadKind } from '../../../models';
import { isGs1DigitalLink, parseGs1DigitalLink } from './gs1-parser.utils';

const UNSAFE_SCHEME_RE = /^(?:javascript|data|vbscript|file|blob):/i;
const AUROLIS_INTERNAL_RE = /^(?:INV-PA-[A-Z0-9_-]+|AUROLIS:[A-Z0-9_.:/-]+|aurolis:\/\/[A-Z0-9_.:/-]+)$/i;
const STOCK_CODE_RE = /^[A-Z0-9][A-Z0-9._/-]{2,31}$/i;

function extractAurolisStockCode(trimmed: string): string | undefined {
  const upper = trimmed.toUpperCase();
  if (upper.startsWith('INV-PA-')) return upper;
  const skuMatch = /^AUROLIS:(?:SKU|STOK|ITEM|PRODUCT):([A-Z0-9._/-]+)$/i.exec(trimmed);
  if (skuMatch) return skuMatch[1].toUpperCase();
  const tail = trimmed.split(/[:/]/).filter(Boolean).pop();
  return tail ? tail.toUpperCase() : undefined;
}

function flattenJsonPrimitives(
  obj: Record<string, unknown>
): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null) {
      out[k] = v as string | number | boolean | null;
    }
  }
  return out;
}

function findJsonStockCode(data: Record<string, string | number | boolean | null>): string | undefined {
  const keys = ['stockCode', 'stokKodu', 'sku', 'code', 'productCode', 'gtin', 'barcode'];
  for (const key of keys) {
    const val = data[key];
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  }
  return undefined;
}

function makeResult(
  kind: QrPayloadKind,
  rawValue: string,
  valid: boolean,
  safeSummary: string,
  extra?: Partial<Omit<QrIntelligenceResult, 'kind' | 'rawValue' | 'valid' | 'allowAutoNavigate' | 'safeSummary'>>
): QrIntelligenceResult {
  // Security invariant: QR payloads MUST NEVER trigger automatic browser navigation.
  return {
    kind,
    rawValue,
    valid,
    allowAutoNavigate: false,
    safeSummary,
    ...extra
  };
}

export function classifyQrPayload(rawValue: string): QrIntelligenceResult {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return makeResult('unknown', rawValue, false, 'Boş QR verisi', { reason: 'Empty QR payload' });
  }

  if (UNSAFE_SCHEME_RE.test(trimmed)) {
    return makeResult('unknown', rawValue, false, 'Güvenli olmayan bağlantı şeması engellendi', {
      reason: 'Blocked unsafe URI scheme'
    });
  }

  if (AUROLIS_INTERNAL_RE.test(trimmed)) {
    const stockCode = extractAurolisStockCode(trimmed);
    return makeResult('aurolis_internal', rawValue, true, `Aurolis dahili kimlik: ${stockCode ?? trimmed}`, {
      stockCode
    });
  }

  if (isGs1DigitalLink(trimmed)) {
    const gs1 = parseGs1DigitalLink(trimmed);
    let domainHost: string | undefined;
    try {
      domainHost = new URL(trimmed).hostname;
    } catch {
      domainHost = undefined;
    }
    if (gs1) {
      const label = gs1.gtin ? `GS1 Digital Link GTIN ${gs1.gtin}` : 'GS1 Digital Link';
      return makeResult('gs1_digital_link', rawValue, true, label, {
        domainHost,
        gs1,
        stockCode: gs1.gtin
      });
    }
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const structuredData = flattenJsonPrimitives(parsed as Record<string, unknown>);
        const stockCode = findJsonStockCode(structuredData);
        return makeResult('structured_json', rawValue, true, `Yapısal JSON QR (${Object.keys(structuredData).length} alan)`, {
          structuredData,
          stockCode
        });
      }
    } catch {
      // Fall through to plain_text if invalid JSON
    }
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      return makeResult(
        'product_url',
        rawValue,
        true,
        `Harici ürün bağlantısı (otomatik yönlendirme kapalı): ${url.hostname}`,
        { domainHost: url.hostname }
      );
    } catch {
      return makeResult('unknown', rawValue, false, 'Geçersiz URL biçimi', { reason: 'Malformed URL' });
    }
  }

  if (STOCK_CODE_RE.test(trimmed) && /[0-9]/.test(trimmed)) {
    const stockCode = trimmed.toUpperCase();
    return makeResult('stock_code', rawValue, true, `Stok kodu: ${stockCode}`, { stockCode });
  }

  const preview = trimmed.length > 64 ? `${trimmed.slice(0, 61)}...` : trimmed;
  return makeResult('plain_text', rawValue, true, `Metin QR: ${preview}`);
}
