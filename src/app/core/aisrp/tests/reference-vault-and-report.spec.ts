import test from 'node:test';
import assert from 'node:assert/strict';
import type { StockReceipt, StokHareketi, StokKarti } from '../../../models';
import {
  buildVaultArchiveBatch,
  isLiveVisibleStockCard,
  mergeReferenceAndLiveCatalog,
  parseReferenceCatalogBundle,
} from '../catalog-knowledge/reference-catalog.utils';
import { buildAtomicQuickReceiptOps } from '../sessions/atomic-quick-receipt.utils';
import { buildStockEntryReport, buildStockEntryReportCsv } from '../sessions/stock-entry-report.utils';

test('Reference Catalog Vault hides legacy/catalogOnly cards from Stock Page and activates on scan', () => {
  const legacyCard: StokKarti = { id: 'old1', productCode: 'PP000608', productName: 'KISA BEYAZ YAY', unit: 'Adet', initialQty: 50, safetyStock: 5, barcode: '8690000000012' };
  const liveCard: StokKarti = { id: 'live1', productCode: 'PP000600', productName: 'KISA KIRMIZI YAY', unit: 'Adet', initialQty: 12, safetyStock: 3, catalogOnly: false, enteredViaCamera: true, activatedAt: '2026-12-16T07:00:00Z' };
  const catalogOnly: StokKarti = { id: 'ref_PP000609', productCode: 'PP000609', productName: 'UZUN YAY', unit: 'Adet', initialQty: 0, safetyStock: 5, catalogOnly: true };

  assert.equal(isLiveVisibleStockCard(legacyCard, true), false);
  assert.equal(isLiveVisibleStockCard(catalogOnly, true), false);
  assert.equal(isLiveVisibleStockCard(liveCard, true), true);

  const parsed = parseReferenceCatalogBundle({
    version: 'v1', generatedAt: '2026-12-16T00:00:00Z', totalRecords: 2,
    items: [['PP000608', 'KISA BEYAZ YAY', 'Aksesuar'], ['PP009999', 'YENİ PARÇA']],
  });
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].catalogOnly, true);

  const merged = mergeReferenceAndLiveCatalog([liveCard], [legacyCard, liveCard], parsed);
  assert.equal(merged.length, 3);
  const yay = merged.find(p => p.productCode === 'PP000608');
  assert.equal(yay?.barcode, '8690000000012', 'Preserves Firestore barcode in AI/Camera guide');

  const archiveBatch = buildVaultArchiveBatch([legacyCard, liveCard, catalogOnly]);
  assert.equal(archiveBatch.length, 1);
  assert.equal(archiveBatch[0].id, 'old1');
  assert.equal(archiveBatch[0].catalogOnly, true);
  assert.equal(archiveBatch[0].initialQty, 0);
});

test('buildAtomicQuickReceiptOps promotes Reference Catalog item from 0 into live inventory atomically', () => {
  const refCard: StokKarti = { id: 'ref_PP009999', productCode: 'PP009999', productName: 'YENİ PARÇA', unit: 'Adet', initialQty: 0, safetyStock: 5, catalogOnly: true };
  const built = buildAtomicQuickReceiptOps({
    receiptId: 'rc_ref_1', receiptNumber: 'FS-2026-00001', type: 'Giriş',
    drafts: [{ partId: 'ref_PP009999', quantity: 15 }], description: 'İlk kamera girişi',
    idempotencyKey: 'idem_ref_1', nowIso: '2026-12-16T08:00:00Z', actor: 'Operatör',
    allowNegativeStock: false, barcodePrefix: 'INV', defaultWarehouseId: 'wh1', defaultLocationId: 'loc1',
    liveParts: new Map(), referenceParts: new Map([['ref_PP009999', refCard]]),
    liveStockItems: new Map(), existingLedger: [],
  });
  assert.equal(built.updatedParts[0].initialQty, 15);
  assert.equal(built.updatedParts[0].catalogOnly, false);
  assert.equal(built.updatedParts[0].enteredViaCamera, true);
  assert.equal(isLiveVisibleStockCard(built.updatedParts[0], true), true);
});

test('buildStockEntryReport reconciles receipts + legacy movements without double-counting and exports CSV', () => {
  const liveParts: StokKarti[] = [
    { id: 'p1', productCode: 'PP000608', productName: 'KISA BEYAZ YAY', unit: 'Adet', initialQty: 25, safetyStock: 5, barcode: '8690000000012', enteredViaCamera: true },
  ];
  const receipts: StockReceipt[] = [{
    id: 'rc1', receiptNumber: 'FS-2026-00001', movementType: 'Giriş', transactionDate: '2026-12-16T08:00:00Z',
    displayDateTime: '16.12.2026 08:00', description: 'Kamera Girişi', status: 'COMPLETED',
    warehouseId: 'wh1', warehouseDisabled: false, responsiblePersonnelId: null, personnelDisabled: true,
    itemCount: 1, totalQuantity: 15, idempotencyKey: 'k1', createdAt: '2026-12-16T08:00:00Z', createdBy: 'Operatör',
    lines: [{
      id: 'l1', receiptId: 'rc1', partId: 'p1', productCode: 'PP000608', productName: 'KISA BEYAZ YAY',
      quantity: 15, unit: 'Adet', movementDirection: 'IN', previousBalance: 0, resultingBalance: 15,
      quantityDelta: 15, movementId: 'm1', ledgerEntryId: 'led1', createdAt: '2026-12-16T08:00:00Z',
    }],
  }];
  const movements: StokHareketi[] = [
    // Exact duplicate of receipt line -> must be deduplicated
    { id: 'm1', date: '2026-12-16', transactionAt: '2026-12-16T08:00:00Z', fisNo: 'FS-2026-00001', type: 'Giriş', productCode: 'PP000608', productName: 'KISA BEYAZ YAY', quantity: 15, location: 'loc1', personel: 'Operatör' },
    // Second separate entry -> must be included
    { id: 'm2', date: '2026-12-16', transactionAt: '2026-12-16T09:15:00Z', fisNo: 'FS-2026-00002', type: 'Giriş', productCode: 'PP000608', productName: 'KISA BEYAZ YAY', quantity: 10, location: 'loc1', personel: 'Operatör', previousQty: 15, resultingQty: 25 },
  ];
  const report = buildStockEntryReport(receipts, movements, liveParts, 'all', Date.parse('2026-12-16T10:00:00Z'));
  assert.equal(report.totalReceiptCount, 2);
  assert.equal(report.uniqueProductCount, 1);
  assert.equal(report.totalEnteredQty, 25);
  assert.equal(report.productRows[0].entryCount, 2);
  assert.equal(report.productRows[0].currentStock, 25);

  const csv = buildStockEntryReportCsv(report);
  assert.ok(csv.includes('STOK GİRİŞ RAPORU'));
  assert.ok(csv.includes('PP000608'));
  assert.ok(csv.includes('FS-2026-00002'));
});
