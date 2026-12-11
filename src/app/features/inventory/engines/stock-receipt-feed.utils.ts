import type { StockReceipt, StockReceiptLine, StokHareketi, StokKarti } from '../../../models';

export interface UnifiedProductMovementStats {
  incomingQty: number;
  outgoingQty: number;
  movementCount: number;
  lastMovementDate: string;
}

export function mergeStockReceiptsFeed(
  persisted: StockReceipt[],
  movements: StokHareketi[],
  parts: StokKarti[]
): StockReceipt[] {
  const byNumber = new Map<string, StockReceipt>();
  for (const r of persisted) {
    byNumber.set(r.receiptNumber || r.id, r);
  }

  const partByCode = new Map(parts.map(p => [p.productCode, p]));
  const legacyGroups = new Map<string, StokHareketi[]>();

  for (const mv of movements) {
    const key = mv.fisNo || mv.id;
    if (byNumber.has(key)) continue;
    const arr = legacyGroups.get(key) || [];
    arr.push(mv);
    legacyGroups.set(key, arr);
  }

  for (const [fisNo, group] of legacyGroups.entries()) {
    const first = group[0];
    const lines: StockReceiptLine[] = group.map((mv, idx) => {
      const part = partByCode.get(mv.productCode);
      const dir: StockReceiptLine['movementDirection'] =
        mv.direction || (mv.type === 'Giriş' ? 'IN' : mv.type === 'Düzeltme' ? 'ADJUST' : 'OUT');
      return {
        id: `legacy_rl_${mv.id}_${idx}`,
        receiptId: `legacy_rc_${fisNo}`,
        partId: part?.id || mv.productCode,
        productCode: mv.productCode,
        productName: mv.productName,
        barcode: part?.barcode,
        quantity: mv.quantity,
        unit: mv.unit || part?.unit || 'Adet',
        movementDirection: dir,
        previousBalance: mv.previousQty ?? 0,
        resultingBalance: mv.resultingQty ?? 0,
        quantityDelta: dir === 'IN' ? mv.quantity : dir === 'OUT' ? -mv.quantity : 0,
        movementId: mv.id,
        ledgerEntryId: `legacy_${mv.id}`,
        createdAt: mv.transactionAt || (mv.date.includes('T') ? mv.date : `${mv.date}T09:00:00.000Z`)
      };
    });

    byNumber.set(fisNo, {
      id: first.receiptId || `legacy_rc_${fisNo}`,
      receiptNumber: fisNo,
      movementType: first.type,
      transactionDate: first.transactionAt || (first.date.includes('T') ? first.date : `${first.date}T09:00:00.000Z`),
      displayDateTime: first.date,
      description: first.notes || '',
      status: first.status || 'COMPLETED',
      warehouseId: null,
      warehouseDisabled: true,
      responsiblePersonnelId: null,
      personnelDisabled: true,
      itemCount: lines.length,
      totalQuantity: lines.reduce((sum, l) => sum + Math.abs(l.quantity), 0),
      idempotencyKey: `legacy:${fisNo}`,
      lines,
      createdAt: first.transactionAt || first.date,
      createdBy: first.personel || 'Sistem'
    });
  }

  return Array.from(byNumber.values()).sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
}

export function computeProductMovementStatsMap(movements: StokHareketi[]): Map<string, UnifiedProductMovementStats> {
  const map = new Map<string, UnifiedProductMovementStats>();
  for (const m of movements) {
    const curr = map.get(m.productCode) || { incomingQty: 0, outgoingQty: 0, movementCount: 0, lastMovementDate: '' };
    if (m.type === 'Giriş' || (m.type === 'Düzeltme' && (m.resultingQty ?? 0) >= (m.previousQty ?? 0))) {
      curr.incomingQty += m.quantity || 0;
    } else if (m.type === 'Çıkış' || m.type === 'Fire/Hurda' || m.type === 'İade' || m.type === 'Düzeltme') {
      curr.outgoingQty += m.quantity || 0;
    }
    curr.movementCount += 1;
    if (!curr.lastMovementDate || m.date > curr.lastMovementDate) {
      curr.lastMovementDate = m.date;
    }
    map.set(m.productCode, curr);
  }
  return map;
}
