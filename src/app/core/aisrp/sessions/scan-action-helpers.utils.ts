/**
 * Authoritative Inventory Balance Summary, Reconciled Last-3 Ledger Query & Quick-Action Helpers.
 * Aggregates location-aware StockItem balances with controlled legacy fallback and reconciles
 * InventoryLedgerEntry + legacy StokHareketi without duplicate transaction rows.
 */
import type { InventoryLedgerEntry, StockItem, StockLocation, StokHareketi, StokKarti, Warehouse } from '../../../models';
import type { VisualMatchStage } from '../recognition/visual-stock-matcher.utils';
import { canonicalSku } from '../recognition/visual-signal-parser.utils';

export interface MultiScannedStockItem {
  readonly productId: string; readonly productCode: string; readonly productName: string;
  readonly barcode?: string; readonly unit: string; readonly image?: string;
  readonly matchedStage: VisualMatchStage; readonly scannedAt: number;
}
export interface LocationStockBreakdown {
  readonly warehouseId: string; readonly warehouseName: string;
  readonly locationId: string; readonly locationCode: string;
  readonly quantity: number; readonly reservedQty: number;
}
export interface AuthoritativeStockSummary {
  readonly totalStock: number; readonly reservedStock: number; readonly availableStock: number;
  readonly safetyStock: number; readonly unit: string; readonly isCritical: boolean; readonly isOutOfStock: boolean;
  readonly source: 'stock_items' | 'legacy_fallback';
  readonly locations: readonly LocationStockBreakdown[];
}
export interface ReconciledTransactionItem {
  readonly id: string; readonly date: string; readonly timestamp: string;
  readonly typeTr: string; readonly direction: 'IN' | 'OUT' | 'ADJUST';
  readonly quantityDelta: number; readonly resultingQty: number | null;
  readonly reference: string; readonly notes: string; readonly source: 'ledger' | 'legacy';
}
export interface QuickMovementPlan { readonly ok: boolean; readonly error?: string; readonly updatedCard?: StokKarti; readonly movement?: StokHareketi; }
export interface QuickCardEditPatch { readonly productName?: string; readonly barcode?: string; readonly safetyStock?: number; readonly notes?: string; readonly initialQty?: number; }

/** Computes Total, Reserved, Available stock & Warehouse/Location breakdown from StockItem records with legacy fallback. */
export function computeAuthoritativeStockSummary(
  card: StokKarti,
  stockItems: readonly StockItem[] = [],
  warehouses: readonly Warehouse[] = [],
  locations: readonly StockLocation[] = []
): AuthoritativeStockSummary {
  const whMap = new Map(warehouses.map(w => [w.id, w.name]));
  const locMap = new Map(locations.map(l => [l.id, l.code || l.name]));
  const matched = stockItems.filter(si => si.partId === card.id);
  const safety = Number(card.safetyStock) || 0;

  if (matched.length > 0) {
    let totalStock = 0; let reservedStock = 0;
    const breakdown: LocationStockBreakdown[] = matched.map(si => {
      const qty = Number(si.quantity) || 0; const res = Math.max(0, Number(si.reservedQty) || 0);
      totalStock += qty; reservedStock += res;
      return {
        warehouseId: si.warehouseId, warehouseName: whMap.get(si.warehouseId) || si.warehouseId,
        locationId: si.locationId, locationCode: locMap.get(si.locationId) || si.locationId,
        quantity: qty, reservedQty: res,
      };
    });
    const availableStock = totalStock - reservedStock;
    return { totalStock, reservedStock, availableStock, safetyStock: safety, unit: card.unit || 'Adet', isCritical: availableStock <= safety, isOutOfStock: totalStock <= 0, source: 'stock_items', locations: breakdown };
  }

  const totalStock = Number(card.initialQty) || 0;
  const reservedStock = Math.max(0, Number(card.reservedQty) || 0);
  const availableStock = totalStock - reservedStock;
  return { totalStock, reservedStock, availableStock, safetyStock: safety, unit: card.unit || 'Adet', isCritical: availableStock <= safety, isOutOfStock: totalStock <= 0, source: 'legacy_fallback', locations: [] };
}

function mapLedgerOpTr(op: InventoryLedgerEntry['operationType']): { typeTr: string; direction: 'IN' | 'OUT' | 'ADJUST' } {
  if (op === 'RECEIVE') return { typeTr: 'Giriş', direction: 'IN' };
  if (op === 'ISSUE') return { typeTr: 'Çıkış', direction: 'OUT' };
  if (op === 'TRANSFER') return { typeTr: 'Transfer', direction: 'ADJUST' };
  return { typeTr: 'Düzeltme', direction: 'ADJUST' };
}

/** Reconciles InventoryLedgerEntry + legacy StokHareketi (deduplicated by documentRef/fisNo) and returns newest `limit` (3). */
export function getReconciledLastTransactions(
  product: Pick<StokKarti, 'id' | 'productCode' | 'productName'>,
  ledgerEntries: readonly InventoryLedgerEntry[],
  legacyMovements: readonly StokHareketi[],
  limit = 3
): ReconciledTransactionItem[] {
  const targetCode = canonicalSku(product.productCode);
  const seenRefs = new Set<string>();
  const rows: ReconciledTransactionItem[] = [];

  for (const led of ledgerEntries) {
    if (led.partId !== product.id && canonicalSku(led.productCode) !== targetCode) continue;
    const ref = (led.documentRef || led.transactionId || '').trim();
    if (ref) seenRefs.add(`${ref.toUpperCase()}::${led.quantityDelta}`);
    const mapped = mapLedgerOpTr(led.operationType);
    rows.push({
      id: led.id, date: (led.timestamp || '').slice(0, 10), timestamp: led.timestamp || '',
      typeTr: mapped.typeTr, direction: mapped.direction, quantityDelta: Number(led.quantityDelta) || 0,
      resultingQty: Number.isFinite(led.resultingQty) ? led.resultingQty : null,
      reference: ref || led.id, notes: led.reason || '', source: 'ledger',
    });
  }

  for (const mv of legacyMovements) {
    if (mv.status === 'REVERSED' || canonicalSku(mv.productCode) !== targetCode) continue;
    const signedDelta = mv.type === 'Çıkış' || mv.type === 'Fire/Hurda' ? -Math.abs(mv.quantity) : mv.type === 'Giriş' || mv.type === 'İade' ? Math.abs(mv.quantity) : ((mv.resultingQty ?? 0) - (mv.previousQty ?? 0) || mv.quantity);
    const refKey = `${(mv.fisNo || '').trim().toUpperCase()}::${signedDelta}`;
    if (mv.fisNo && seenRefs.has(refKey)) continue; // Already present in authoritative ledger
    rows.push({
      id: mv.id, date: mv.date || (mv.transactionAt || '').slice(0, 10), timestamp: mv.transactionAt || `${mv.date}T00:00:00Z`,
      typeTr: mv.type, direction: mv.direction ?? (signedDelta < 0 ? 'OUT' : signedDelta > 0 ? 'IN' : 'ADJUST'),
      quantityDelta: signedDelta, resultingQty: mv.resultingQty ?? null,
      reference: mv.fisNo || mv.id, notes: mv.notes || '', source: 'legacy',
    });
  }

  return rows.sort((a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0)).slice(0, Math.max(1, limit));
}

export function getRecentMovementsForProduct(product: Pick<StokKarti, 'productCode' | 'productName'>, movements: readonly StokHareketi[], limit = 3): StokHareketi[] {
  const targetCode = canonicalSku(product.productCode);
  return movements.filter(m => m.status !== 'REVERSED' && canonicalSku(m.productCode) === targetCode)
    .sort((a, b) => (Date.parse(b.transactionAt ?? b.date ?? '') || 0) - (Date.parse(a.transactionAt ?? a.date ?? '') || 0))
    .slice(0, Math.max(1, limit));
}

export function buildQuickScanMovement(card: StokKarti, type: 'Giriş' | 'Çıkış' | 'Düzeltme', rawQuantity: number, options?: { notes?: string; location?: string; personel?: string; nowIso?: string }): QuickMovementPlan {
  const qty = Number(rawQuantity);
  if (!Number.isFinite(qty) || (type !== 'Düzeltme' && qty <= 0)) return { ok: false, error: 'Geçerli ve sıfırdan büyük bir miktar girin.' };
  const currentQty = Number(card.initialQty) || 0;
  if (type === 'Çıkış' && qty > currentQty) return { ok: false, error: `Yetersiz stok! Mevcut stok: ${currentQty} ${card.unit}` };
  const resultingQty = type === 'Giriş' ? currentQty + qty : type === 'Çıkış' ? Math.max(0, currentQty - qty) : Math.max(0, qty);
  const nowIso = options?.nowIso ?? new Date().toISOString(); const dateOnly = nowIso.slice(0, 10); const ts = Date.now();
  const movement: StokHareketi = {
    id: `cam-mv-${ts}-${Math.floor(Math.random() * 1000)}`, date: dateOnly, transactionAt: nowIso,
    fisNo: `KAM-${dateOnly.replace(/-/g, '')}-${String(ts).slice(-4)}`, type,
    direction: type === 'Giriş' ? 'IN' : type === 'Çıkış' ? 'OUT' : 'ADJUST',
    productCode: card.productCode, productName: card.productName, quantity: type === 'Düzeltme' ? Math.abs(resultingQty - currentQty) : qty,
    previousQty: currentQty, resultingQty, unit: card.unit, location: options?.location?.trim() || 'Merkez Depo',
    personel: options?.personel?.trim() || 'Kamera Hızlı İşlem', notes: options?.notes?.trim() || `Kamera hızlı ${type.toLowerCase()}`, status: 'COMPLETED',
  };
  return { ok: true, updatedCard: { ...card, initialQty: resultingQty }, movement };
}

export function buildQuickCardEditPlan(card: StokKarti, patch: QuickCardEditPatch, nowIso = new Date().toISOString()): { updatedCard: StokKarti; movement: StokHareketi | null } {
  const targetQty = patch.initialQty !== undefined && Number.isFinite(patch.initialQty) ? Math.max(0, patch.initialQty) : card.initialQty;
  const updatedCard: StokKarti = {
    ...card, productName: patch.productName?.trim() || card.productName,
    barcode: patch.barcode !== undefined ? (patch.barcode.trim() || undefined) : card.barcode,
    safetyStock: patch.safetyStock !== undefined && Number.isFinite(patch.safetyStock) ? Math.max(0, patch.safetyStock) : card.safetyStock,
    notes: patch.notes !== undefined ? patch.notes.trim() : card.notes, initialQty: targetQty,
  };
  if (targetQty !== (Number(card.initialQty) || 0)) {
    return { updatedCard, movement: buildQuickScanMovement(card, 'Düzeltme', targetQty, { notes: 'Kamera pop-up stok düzeltme', nowIso }).movement ?? null };
  }
  return { updatedCard, movement: null };
}

export function addUniqueMultiScanItem(list: readonly MultiScannedStockItem[], product: StokKarti, matchedStage: VisualMatchStage, now = Date.now()): { items: MultiScannedStockItem[]; isClone: boolean; existing?: MultiScannedStockItem } {
  const canonCode = canonicalSku(product.productCode);
  const existing = list.find(i => i.productId === product.id || canonicalSku(i.productCode) === canonCode);
  if (existing) return { items: [...list], isClone: true, existing };
  return { items: [{ productId: product.id, productCode: product.productCode, productName: product.productName, barcode: product.barcode, unit: product.unit || 'Adet', image: product.image, matchedStage, scannedAt: now }, ...list], isClone: false };
}

export function removeMultiScanItem(list: readonly MultiScannedStockItem[], productId: string): MultiScannedStockItem[] {
  return list.filter(i => i.productId !== productId);
}
