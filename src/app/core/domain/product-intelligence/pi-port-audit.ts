import type { PiPortAuditFlag, PiPortClassification } from '../../../models';
import { normPortCompact } from './pi-port-normalize';

function isNonStandardCode(code: string): string | null {
  const trimmed = (code || '').trim();
  if (!trimmed) return 'Stok kodu boş.';
  if (/[a-z]/.test(trimmed)) return `Küçük harf içeriyor (${trimmed}) — PP00... standardıyla uyumsuz.`;
  if (!/^PP(A|OFS|M)?\d+([/-]\d+)?$/i.test(trimmed)) {
    return 'PP... standart stok kodu düzenine uymuyor (kısa/sayısal/harf kodu).';
  }
  if (/^PP0{2}\d{4,}$/.test(trimmed) === false && /^PP\d+$/.test(trimmed) && (trimmed.length === 7 || trimmed.length === 9)) {
    return `Eksik veya fazla sıfır içeriyor (${trimmed}) — benzer PP kodlarıyla karışabilir.`;
  }
  return null;
}

function duplicateSignature(name: string): string {
  return normPortCompact(name).replace(/\s+/g, ' ').trim();
}

export function detectPortCatalogAnomalies(items: PiPortClassification[]): PiPortAuditFlag[] {
  const flags: PiPortAuditFlag[] = [];

  for (const item of items) {
    if (item.confidenceBand !== 'HIGH') {
      flags.push({
        flagType: 'EMIN_OLUNAMAYAN_ATAMA',
        label: 'Emin olmadığım atama',
        stockCode: item.stockCode,
        productName: item.productName,
        assignedPath: `${item.kategori} / ${item.altKategori}`,
        note: item.reviewNote || `${item.confidenceBand} güven seviyesi — manuel doğrulama önerilir.`
      });
    }
  }

  const byNorm = new Map<string, PiPortClassification[]>();
  for (const item of items) {
    const sig = duplicateSignature(item.productName);
    if (!sig || item.anaGrup === 'MAMUL - PİLATES SPOR ALETİ') continue;
    const list = byNorm.get(sig) ?? [];
    list.push(item);
    byNorm.set(sig, list);
  }
  for (const group of byNorm.values()) {
    const distinctCodes = new Set(group.map(g => g.stockCode));
    if (distinctCodes.size > 1) {
      for (const g of group) {
        flags.push({
          flagType: 'MUKERRER_KALEM',
          label: 'Mükerrer / benzer kalem',
          stockCode: g.stockCode,
          productName: g.productName,
          assignedPath: `${g.kategori} / ${g.altKategori}`,
          note: `Aynı/benzer ürün adı ${distinctCodes.size} farklı stok kodunda görünüyor.`
        });
      }
    }
  }

  for (const item of items) {
    const codeIssue = isNonStandardCode(item.stockCode);
    if (codeIssue) {
      flags.push({
        flagType: 'STANDART_DISI_KOD',
        label: 'Standart dışı stok kodu',
        stockCode: item.stockCode,
        productName: item.productName,
        assignedPath: `${item.kategori} / ${item.altKategori}`,
        note: codeIssue
      });
    }
    if (item.anaDepoQty < 0) {
      flags.push({
        flagType: 'NEGATIF_STOK',
        label: 'Negatif stok',
        stockCode: item.stockCode,
        productName: item.productName,
        assignedPath: `${item.kategori} / ${item.altKategori}`,
        note: `Ana Depo = ${item.anaDepoQty}`
      });
    }
  }

  return flags;
}
