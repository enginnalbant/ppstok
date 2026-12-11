import { Cari, CariMovement, MutabakatRecord, Siparis, SubcontractingWork } from '../../../models';
import { convertToTry } from '../../../core/domain/currency.utils';
import { isOrderFullyDelivered } from '../../../core/domain/order-status.utils';
import { getOrderTotalWithVat } from '../../../core/domain/order-summary.utils';
import { getNextUpcomingDueMovement } from '../../../core/domain/vendor-kpi.utils';
import { wasmComputeReconciliation } from '../../../core/wasm/wasm-engine';

export interface CariStatementMovement extends CariMovement {
  balanceAfter: number;
}

export interface CariStatement extends Cari {
  movements: CariStatementMovement[];
  totalBalance: number;
  overdueAmount: number;
  allOrders: Siparis[];
  openOrders: Siparis[];
  subworks: SubcontractingWork[];
  dueCount: number;
  nextDueInfo: { dueDate: string; amount: number; currency: string; avgPaymentDays: number };
  mutabakatRecord: MutabakatRecord | null;
  lastActivity: string | null;
}

export function computeCariStatements(
  cariler: Cari[],
  movements: CariMovement[],
  orders: Siparis[],
  subworks: SubcontractingWork[],
  mutabakatRecords: MutabakatRecord[],
  today: string
): CariStatement[] {
  return cariler.map(cari => {
    const cariMoves = movements
      .filter(m => m.cariId === cari.id)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

    const wasmRec = wasmComputeReconciliation(
      cariMoves.map(m => m.amount),
      cariMoves.map(m => m.direction)
    );
    let runningBalance = 0;
    const history: CariStatementMovement[] = cariMoves.map((m, idx) => {
      if (wasmRec) {
        runningBalance = wasmRec.runningBalances[idx];
      } else {
        runningBalance += m.direction === 'A' ? m.amount : -m.amount;
      }
      return { ...m, balanceAfter: runningBalance };
    });

    const cariOrders = orders.filter(o => o.cariId === cari.id && !o.cancelled);
    const openOrders = cariOrders.filter(o => !isOrderFullyDelivered(o));
    const completedOrders = cariOrders.filter(o => isOrderFullyDelivered(o));
    const completedOrdersTotal = completedOrders.reduce(
      (sum, o) => sum + convertToTry(getOrderTotalWithVat(o), o.currency),
      0
    );

    const cariSubworks = subworks.filter(w => w.subcontractorId === cari.id);
    const dueMovements = cariMoves.filter(m => m.direction === 'A' && m.dueDate && m.dueDate <= today);
    const overdueAmount = dueMovements.reduce((sum, m) => sum + m.amount, 0);
    const nextDueInfo = getNextUpcomingDueMovement(cariMoves);
    const existingMutabakat = mutabakatRecords.find(r => r.cariId === cari.id) || null;

    return {
      ...cari,
      movements: history,
      totalBalance: runningBalance + completedOrdersTotal,
      overdueAmount,
      allOrders: cariOrders,
      openOrders,
      subworks: cariSubworks,
      dueCount: dueMovements.length,
      nextDueInfo,
      mutabakatRecord: existingMutabakat,
      lastActivity: history.length > 0 ? history[history.length - 1].date : null
    };
  });
}

export function computeAvgCariVade(orders: Siparis[]): number {
  const active = orders.filter(o => !o.cancelled);
  if (active.length === 0) return 0;
  const totalVade = active.reduce((sum, o) => sum + (o.vadeDays || 0), 0);
  return Math.round(totalVade / active.length);
}

export function resolveCariMovementDirection(type: string): 'A' | 'B' {
  const upper = type.toUpperCase();
  if (
    upper === 'SATIŞ FATURASI' ||
    upper === 'ÖDEME' ||
    upper === 'İADE' ||
    upper === 'BORÇ DEKONTU' ||
    upper === 'İSKONTO'
  ) {
    return 'B';
  }
  return 'A';
}
