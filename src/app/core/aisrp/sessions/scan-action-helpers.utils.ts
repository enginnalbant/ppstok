/**
 * Pure domain helpers for Single-Scan Interactive Popup & Anti-Clone Multi-Scan List.
 * Handles: last-3 movement lookup, quick Stock In/Out/Edit plan generation with
 * negative-stock protection, and strict anti-clone deduplication for multi-scan mode.
 */
import type { StokHareketi, StokKarti } from '../../../models';
import type { VisualMatchStage } from '../recognition/visual-stock-matcher.utils';
import { canonicalSku } from '../recognition/visual-signal-parser.utils';

export interface MultiScannedStockItem {
  readonly productId: string;
  readonly productCode: string;
  readonly productName: string;
  readonly barcode?: string;
  readonly unit: string;
  readonly image?: string;
  readonly matchedStage: VisualMatchStage;
  readonly scannedAt: number;
}

export interface QuickMovementPlan {
  readonly ok: boolean;
  readonly error?: string;
  readonly updatedCard?: StokKarti;
  readonly movement?: StokHareketi;
}

export interface QuickCardEditPatch {
  readonly productName?: string;
  readonly barcode?: string;
  readonly safetyStock?: number;
  readonly notes?: string;
  readonly initialQty?: number;
}

/** Returns up to `limit` (default 3) most recent stock movements for a product, newest first. */
export function getRecentMovementsForProduct(
  product: Pick<StokKarti, 'productCode' | 'productName'>,
  movements: readonly StokHareketi[],
  limit = 3
): StokHareketi[] {
  const targetCode = canonicalSku(product.productCode);
  return movements
    .filter(m => m.status !== 'REVERSED' && canonicalSku(m.productCode) === targetCode)
    .sort((a, b) => {
      const ta = Date.parse(a.transactionAt ?? a.date ?? '') || 0;
      const tb = Date.parse(b.transactionAt ?? b.date ?? '') || 0;
      return tb - ta;
    })
    .slice(0, Math.max(1, limit));
}

/** Builds an authoritative Stock In / Stock Out / Adjustment movement + updated StokKarti. */
export function buildQuickScanMovement(
  card: StokKarti,
  type: 'Giriş' | 'Çıkış' | 'Düzeltme',
  rawQuantity: number,
  options?: { notes?: string; location?: string; personel?: string; nowIso?: string }
): QuickMovementPlan {
  const qty = Number(rawQuantity);
  if (!Number.isFinite(qty) || (type !== 'Düzeltme' && qty <= 0)) {
    return { ok: false, error: 'Geçerli ve sıfırdan büyük bir miktar girin.' };
  }
  const currentQty = Number(card.initialQty) || 0;
  if (type === 'Çıkış' && qty > currentQty) {
    return { ok: false, error: `Yetersiz stok! Mevcut stok: ${currentQty} ${card.unit}` };
  }

  const resultingQty = type === 'Giriş'
    ? currentQty + qty
    : type === 'Çıkış'
      ? Math.max(0, currentQty - qty)
      : Math.max(0, qty);
  const delta = resultingQty - currentQty;
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const dateOnly = nowIso.slice(0, 10);
  const ts = Date.now();

  const movement: StokHareketi = {
    id: `cam-mv-${ts}-${Math.floor(Math.random() * 1000)}`,
    date: dateOnly,
    transactionAt: nowIso,
    fisNo: `KAM-${dateOnly.replace(/-/g, '')}-${String(ts).slice(-4)}`,
    type,
    direction: type === 'Giriş' ? 'IN' : type === 'Çıkış' ? 'OUT' : 'ADJUST',
    productCode: card.productCode,
    productName: card.productName,
    quantity: type === 'Düzeltme' ? Math.abs(delta) : qty,
    previousQty: currentQty,
    resultingQty,
    unit: card.unit,
    location: options?.location?.trim() || 'Merkez Depo',
    personel: options?.personel?.trim() || 'Kamera Hızlı İşlem',
    notes: options?.notes?.trim() || `Akıllı kamera hızlı ${type.toLowerCase()} işlemi`,
    status: 'COMPLETED',
  };

  return {
    ok: true,
    updatedCard: { ...card, initialQty: resultingQty },
    movement,
  };
}

/** Applies inline card edits safely without losing existing metadata; generates Düzeltme movement if qty changed. */
export function buildQuickCardEditPlan(
  card: StokKarti,
  patch: QuickCardEditPatch,
  nowIso = new Date().toISOString()
): { updatedCard: StokKarti; movement: StokHareketi | null } {
  const nextName = patch.productName !== undefined && patch.productName.trim() ? patch.productName.trim() : card.productName;
  const nextBarcode = patch.barcode !== undefined ? (patch.barcode.trim() || undefined) : card.barcode;
  const nextSafety = patch.safetyStock !== undefined && Number.isFinite(patch.safetyStock) ? Math.max(0, patch.safetyStock) : card.safetyStock;
  const nextNotes = patch.notes !== undefined ? patch.notes.trim() : card.notes;
  const targetQty = patch.initialQty !== undefined && Number.isFinite(patch.initialQty) ? Math.max(0, patch.initialQty) : card.initialQty;

  const baseCard: StokKarti = {
    ...card,
    productName: nextName,
    barcode: nextBarcode,
    safetyStock: nextSafety,
    notes: nextNotes,
    initialQty: targetQty,
  };

  if (targetQty !== (Number(card.initialQty) || 0)) {
    const plan = buildQuickScanMovement(card, 'Düzeltme', targetQty, {
      notes: 'Kamera pop-up hızlı stok düzenleme',
      nowIso,
    });
    return { updatedCard: baseCard, movement: plan.movement ?? null };
  }
  return { updatedCard: baseCard, movement: null };
}

/**
 * Adds a scanned product to the Multi-Scan list with strict Anti-Clone protection.
 * If the same productId or canonical productCode is already in the list, returns isClone=true
 * without inserting a duplicate row.
 */
export function addUniqueMultiScanItem(
  list: readonly MultiScannedStockItem[],
  product: StokKarti,
  matchedStage: VisualMatchStage,
  now = Date.now()
): { items: MultiScannedStockItem[]; isClone: boolean; existing?: MultiScannedStockItem } {
  const canonCode = canonicalSku(product.productCode);
  const existing = list.find(i => i.productId === product.id || canonicalSku(i.productCode) === canonCode);
  if (existing) {
    return { items: [...list], isClone: true, existing };
  }
  const entry: MultiScannedStockItem = {
    productId: product.id,
    productCode: product.productCode,
    productName: product.productName,
    barcode: product.barcode,
    unit: product.unit || 'Adet',
    image: product.image,
    matchedStage,
    scannedAt: now,
  };
  return { items: [entry, ...list], isClone: false };
}

export function removeMultiScanItem(list: readonly MultiScannedStockItem[], productId: string): MultiScannedStockItem[] {
  return list.filter(i => i.productId !== productId);
}
