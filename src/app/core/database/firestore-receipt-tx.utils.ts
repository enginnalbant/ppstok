import { doc, runTransaction } from 'firebase/firestore';
import type { InventoryCounter, StockItem, StokKarti } from '../../models';
import { firestore } from './firebase.config';
import { cleanUndefined, FirestoreOperationType, handleFirestoreError, type AtomicWriteOperation } from './firestore-helpers';

export interface ReceiptTransactionContext {
  receiptId: string;
  year: number;
  fallbackSeq: number;
  partIds: string[];
  stockItemIds: string[];
  nowIso: string;
  buildOps: (
    liveParts: Map<string, StokKarti>,
    liveStockItems: Map<string, StockItem>,
    nextSeq: number
  ) => AtomicWriteOperation[];
}

export async function runAtomicReceiptTransaction(ctx: ReceiptTransactionContext): Promise<number> {
  const counterId = `receipt_${ctx.year}`;
  const counterRef = doc(firestore, 'inventoryCounters', counterId);
  const receiptRef = doc(firestore, 'stockReceipts', ctx.receiptId);
  const uniquePartIds = Array.from(new Set(ctx.partIds));
  const uniqueStockItemIds = Array.from(new Set(ctx.stockItemIds));

  try {
    return await runTransaction(firestore, async tx => {
      const counterSnap = await tx.get(counterRef);
      const receiptSnap = await tx.get(receiptRef);
      if (receiptSnap.exists()) {
        throw new Error('Bu fiş daha önce kaydedilmiş (yinelenen işlem engellendi).');
      }

      const partSnaps = await Promise.all(uniquePartIds.map(id => tx.get(doc(firestore, 'stoklar', id))));
      const stockItemSnaps = await Promise.all(uniqueStockItemIds.map(id => tx.get(doc(firestore, 'stockItems', id))));

      const liveParts = new Map<string, StokKarti>();
      for (const snap of partSnaps) {
        if (snap.exists()) {
          liveParts.set(snap.id, snap.data() as StokKarti);
        }
      }

      const liveStockItems = new Map<string, StockItem>();
      for (const snap of stockItemSnaps) {
        if (snap.exists()) {
          liveStockItems.set(snap.id, snap.data() as StockItem);
        }
      }

      const currentSeq = counterSnap.exists() ? Number((counterSnap.data() as InventoryCounter).lastSeq || 0) : 0;
      const nextSeq = Math.max(currentSeq, ctx.fallbackSeq) + 1;
      const ops = ctx.buildOps(liveParts, liveStockItems, nextSeq);

      const counterDoc: InventoryCounter = {
        id: counterId,
        year: ctx.year,
        lastSeq: nextSeq,
        updatedAt: ctx.nowIso
      };
      tx.set(counterRef, cleanUndefined(counterDoc as unknown as Record<string, unknown>));

      for (const op of ops) {
        const ref = doc(firestore, op.colName, op.id);
        if (op.mode === 'delete') {
          tx.delete(ref);
        } else {
          tx.set(ref, cleanUndefined(op.data));
        }
      }
      return nextSeq;
    });
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.WRITE, `runAtomicReceiptTransaction(${ctx.receiptId})`);
  }
}
