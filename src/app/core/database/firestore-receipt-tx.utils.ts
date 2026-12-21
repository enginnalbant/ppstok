import { doc, runTransaction } from 'firebase/firestore';
import type { InventoryCounter, StockItem, StockReceipt, StokKarti } from '../../models';
import type { StockCommandState } from '../domain/stock-receipt-command.types';
import { firestore } from './firebase.config';
import {
  type AtomicWriteOperation,
  FirestoreOperationType,
  getCurrentAuthUid,
  handleFirestoreError,
  stampOwner
} from './firestore-helpers';
import {
  commitLocalAtomicOperations,
  readLocalCollection
} from './local-fallback-store.utils';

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

export interface DomainCommandTxContext<TResult> {
  year: number;
  fallbackSeq: number;
  partIds: string[];
  stockItemIds: string[];
  receiptIds: string[];
  cachedReceipts?: readonly StockReceipt[];
  nowIso: string;
  plan: (
    liveState: StockCommandState,
    nextSeq: number
  ) => { status: 'APPLIED' | 'IDEMPOTENT_REPLAY'; ops: AtomicWriteOperation[]; result: TResult };
}

export async function runAtomicReceiptTransaction(ctx: ReceiptTransactionContext): Promise<number> {
  const uid = getCurrentAuthUid();
  if (!uid) {
    const counters = readLocalCollection<InventoryCounter>('inventoryCounters');
    const counterId = `local_receipt_${ctx.year}`;
    const existingCounter = counters.find(c => c.id === counterId);
    const nextSeq = Math.max(Number(existingCounter?.lastSeq || 0), ctx.fallbackSeq) + 1;
    const liveParts = new Map(readLocalCollection<StokKarti>('stoklar').map(p => [p.id, p]));
    const liveStockItems = new Map(readLocalCollection<StockItem>('stockItems').map(s => [s.id, s]));
    const ops = ctx.buildOps(liveParts, liveStockItems, nextSeq);
    const counterDoc: InventoryCounter = { id: counterId, year: ctx.year, lastSeq: nextSeq, updatedAt: ctx.nowIso };
    commitLocalAtomicOperations([
      { colName: 'inventoryCounters', id: counterId, data: counterDoc as unknown as Record<string, unknown> },
      ...ops
    ]);
    return nextSeq;
  }
  const counterId = `${uid}_receipt_${ctx.year}`;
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
      for (const snap of partSnaps) if (snap.exists()) liveParts.set(snap.id, snap.data() as StokKarti);
      const liveStockItems = new Map<string, StockItem>();
      for (const snap of stockItemSnaps) if (snap.exists()) liveStockItems.set(snap.id, snap.data() as StockItem);
      const currentSeq = counterSnap.exists() ? Number((counterSnap.data() as InventoryCounter).lastSeq || 0) : 0;
      const nextSeq = Math.max(currentSeq, ctx.fallbackSeq) + 1;
      const ops = ctx.buildOps(liveParts, liveStockItems, nextSeq);
      const counterDoc: InventoryCounter = { id: counterId, year: ctx.year, lastSeq: nextSeq, updatedAt: ctx.nowIso };
      tx.set(counterRef, stampOwner(counterDoc as unknown as Record<string, unknown>, uid));
      for (const op of ops) {
        const ref = doc(firestore, op.colName, op.id);
        if (op.mode === 'delete') tx.delete(ref);
        else tx.set(ref, stampOwner(op.data, uid));
      }
      return nextSeq;
    });
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.WRITE, `runAtomicReceiptTransaction(${ctx.receiptId})`);
  }
}

export async function runAtomicDomainCommandTx<TResult>(ctx: DomainCommandTxContext<TResult>): Promise<TResult> {
  const uid = getCurrentAuthUid();
  if (!uid) {
    const counters = readLocalCollection<InventoryCounter>('inventoryCounters');
    const counterId = `local_receipt_${ctx.year}`;
    const existingCounter = counters.find(c => c.id === counterId);
    const nextSeq = Math.max(Number(existingCounter?.lastSeq || 0), ctx.fallbackSeq) + 1;
    const liveState: StockCommandState = {
      parts: new Map(readLocalCollection<StokKarti>('stoklar').map(p => [p.id, p])),
      stockItems: new Map(readLocalCollection<StockItem>('stockItems').map(s => [s.id, s])),
      receipts: new Map(readLocalCollection<StockReceipt>('stockReceipts').map(r => [r.id, r]))
    };
    const planned = ctx.plan(liveState, nextSeq);
    if (planned.status === 'IDEMPOTENT_REPLAY') return planned.result;
    const counterDoc: InventoryCounter = { id: counterId, year: ctx.year, lastSeq: nextSeq, updatedAt: ctx.nowIso };
    commitLocalAtomicOperations([
      { colName: 'inventoryCounters', id: counterId, data: counterDoc as unknown as Record<string, unknown> },
      ...planned.ops
    ]);
    return planned.result;
  }

  const counterId = `${uid}_receipt_${ctx.year}`;
  const counterRef = doc(firestore, 'inventoryCounters', counterId);
  const uniquePartIds = Array.from(new Set(ctx.partIds));
  const uniqueStockItemIds = Array.from(new Set(ctx.stockItemIds));
  const uniqueReceiptIds = Array.from(new Set(ctx.receiptIds));

  return await runTransaction(firestore, async tx => {
    const [counterSnap, partSnaps, stockItemSnaps, receiptSnaps] = await Promise.all([
      tx.get(counterRef),
      Promise.all(uniquePartIds.map(id => tx.get(doc(firestore, 'stoklar', id)))),
      Promise.all(uniqueStockItemIds.map(id => tx.get(doc(firestore, 'stockItems', id)))),
      Promise.all(uniqueReceiptIds.map(id => tx.get(doc(firestore, 'stockReceipts', id))))
    ]);

    const liveParts = new Map<string, StokKarti>();
    for (const snap of partSnaps) if (snap.exists()) liveParts.set(snap.id, snap.data() as StokKarti);
    const liveStockItems = new Map<string, StockItem>();
    for (const snap of stockItemSnaps) if (snap.exists()) liveStockItems.set(snap.id, snap.data() as StockItem);
    const liveReceipts = new Map<string, StockReceipt>();
    for (const cached of ctx.cachedReceipts ?? []) liveReceipts.set(cached.id, cached);
    for (const snap of receiptSnaps) if (snap.exists()) liveReceipts.set(snap.id, snap.data() as StockReceipt);

    const currentSeq = counterSnap.exists() ? Number((counterSnap.data() as InventoryCounter).lastSeq || 0) : 0;
    const nextSeq = Math.max(currentSeq, ctx.fallbackSeq) + 1;
    const planned = ctx.plan({ parts: liveParts, stockItems: liveStockItems, receipts: liveReceipts }, nextSeq);
    if (planned.status === 'IDEMPOTENT_REPLAY') return planned.result;

    const counterDoc: InventoryCounter = { id: counterId, year: ctx.year, lastSeq: nextSeq, updatedAt: ctx.nowIso };
    tx.set(counterRef, stampOwner(counterDoc as unknown as Record<string, unknown>, uid));
    for (const op of planned.ops) {
      const ref = doc(firestore, op.colName, op.id);
      if (op.mode === 'delete') tx.delete(ref);
      else tx.set(ref, stampOwner(op.data, uid));
    }
    return planned.result;
  });
}
