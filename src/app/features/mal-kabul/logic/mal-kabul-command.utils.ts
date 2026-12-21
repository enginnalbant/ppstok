import type { AtomicWriteOperation } from '../../../core/database/firestore-helpers';
import type { ExecuteReceiveStockRequest } from '../../../core/database/stock-receipt-command.service';
import { createDomainError } from '../../../core/domain/domain-errors.utils';
import type { ReceiveStockLineInput } from '../../../core/domain/stock-receipt-command.types';
import type {
  Cari, CariMovement, Delivery, Siparis, SiparisKalem, StokKarti, SubcontractingWork
} from '../../../models';
import type { SerbestKabulItem } from './mal-kabul-serbest.utils';

export interface MalKabulReceivePlan {
  readonly request: ExecuteReceiveStockRequest;
  readonly summaryLines: readonly string[];
}

function findActivePart(stokKartlari: readonly StokKarti[], productCode: string): StokKarti {
  const normalized = (productCode ?? '').trim().toUpperCase();
  const part = stokKartlari.find(s => (s.productCode ?? '').trim().toUpperCase() === normalized);
  if (!part) {
    throw createDomainError('NOT_FOUND', `Aktif envanter kapsamında "${productCode}" stok kartı bulunamadı. Önce ürün kartını oluşturun.`);
  }
  return part;
}

function toReceiveLine(
  part: StokKarti, quantity: number, warehouseId: string, locationId: string,
  unitCost: number, currency: string, notes: string
): ReceiveStockLineInput {
  return {
    partId: part.id, productCode: part.productCode, productName: part.productName,
    quantity, unit: part.unit || 'Adet', warehouseId, locationId, unitCost, currency, notes: notes.trim()
  };
}

export function buildSiparisReceivePlan(params: {
  order: Siparis; item: SiparisKalem; qty: number; date: string; notes: string;
  stokKartlari: readonly StokKarti[]; warehouseId: string; locationId: string;
  idempotencyKey: string; receiptId: string; nowIso: string;
}): MalKabulReceivePlan {
  const part = findActivePart(params.stokKartlari, params.item.productCode);
  const newDel: Delivery = { id: `d_mk_${params.receiptId}`, date: params.date, quantity: params.qty, note: params.notes.trim() || undefined };
  const updatedItems = params.order.items.map(it =>
    it.id === params.item.id ? { ...it, deliveries: [...(it.deliveries || []), newDel] } : it
  );
  const isFull = updatedItems.every(it => (it.deliveries || []).reduce((sum, d) => sum + d.quantity, 0) >= it.quantity);
  const updatedOrder: Siparis = { ...params.order, items: updatedItems, siparisDurumu: isFull ? 'Tamamlandı' : params.order.siparisDurumu };
  const line = toReceiveLine(part, params.qty, params.warehouseId, params.locationId, Number(params.item.unitPrice ?? part.purchasePrice ?? 0), params.order.currency || 'TRY', params.notes);
  return {
    request: {
      receiptId: params.receiptId, idempotencyKey: params.idempotencyKey, sourceKind: 'PURCHASE_ORDER',
      sourceRefId: params.order.id, receiptPrefix: 'MK-SIP', nowIso: params.nowIso, lines: [line],
      description: `Sipariş No ${params.order.orderNo} mal kabulü${params.notes.trim() ? ` - ${params.notes.trim()}` : ''}`,
      extraOps: [{ colName: 'siparisler', id: updatedOrder.id, data: updatedOrder as unknown as Record<string, unknown> }]
    },
    summaryLines: [`Sipariş No ${params.order.orderNo}: ${params.qty} ${line.unit} ${part.productName}`]
  };
}

export function buildFasonReceivePlan(params: {
  fason: SubcontractingWork; qty: number; date: string; notes: string;
  stokKartlari: readonly StokKarti[]; warehouseId: string; locationId: string;
  idempotencyKey: string; receiptId: string; nowIso: string;
}): MalKabulReceivePlan {
  const part = findActivePart(params.stokKartlari, params.fason.productCode);
  const totalReceived = (params.fason.receivedQty || 0) + params.qty;
  const updatedWork: SubcontractingWork = {
    ...params.fason,
    status: totalReceived >= params.fason.quantity ? 'TESLİM ALINDI' : params.fason.status,
    receivedQty: totalReceived, receivedDate: params.date,
    notes: params.notes.trim() ? `${params.fason.notes || ''}\n[Mal Kabul Notu: ${params.notes.trim()}]`.trim() : params.fason.notes
  };
  const line = toReceiveLine(part, params.qty, params.warehouseId, params.locationId, Number(part.purchasePrice ?? 0), 'TRY', params.notes);
  return {
    request: {
      receiptId: params.receiptId, idempotencyKey: params.idempotencyKey, sourceKind: 'SUBCONTRACT',
      sourceRefId: params.fason.id, receiptPrefix: 'MK-FSN', nowIso: params.nowIso, lines: [line],
      description: `Fason No ${params.fason.fasonNo || params.fason.id} mal kabulü`,
      extraOps: [{ colName: 'fasonIsler', id: updatedWork.id, data: updatedWork as unknown as Record<string, unknown> }]
    },
    summaryLines: [`Fason No ${params.fason.fasonNo || params.fason.id}: ${params.qty} ${line.unit} ${part.productName}`]
  };
}

export function buildSerbestReceivePlan(params: {
  cari: Cari; date: string; items: readonly SerbestKabulItem[]; createCariMovement: boolean;
  stokKartlari: readonly StokKarti[]; warehouseId: string; locationId: string;
  idempotencyKey: string; receiptId: string; nowIso: string;
}): MalKabulReceivePlan {
  if (params.items.length === 0) {
    throw createDomainError('VALIDATION_ERROR', 'En az bir serbest mal kabul kalemi eklenmelidir.');
  }
  let totalCariAmount = 0;
  const summaryLines: string[] = [];
  const lines = params.items.map(item => {
    const part = findActivePart(params.stokKartlari, item.productCode);
    totalCariAmount += item.quantity * item.unitPrice;
    summaryLines.push(`${item.quantity} ${part.unit || 'Adet'} ${part.productName}`);
    return toReceiveLine(part, item.quantity, params.warehouseId, params.locationId, item.unitPrice, 'TRY', item.notes);
  });

  const extraOps: AtomicWriteOperation[] = [];
  if (params.createCariMovement && totalCariAmount > 0) {
    const cariMove: CariMovement = {
      id: `tx_mk_${params.receiptId}`, cariId: params.cari.id, date: params.date, dueDate: params.date,
      type: 'ALIŞ FATURASI', amount: totalCariAmount, currency: '₺',
      description: `Serbest Mal Kabulü (${params.items.length} Kalem) - Fiş ID: ${params.receiptId}`,
      documentNo: params.receiptId, direction: 'B'
    };
    extraOps.push({ colName: 'cariHareketleri', id: cariMove.id, data: cariMove as unknown as Record<string, unknown> });
  }
  return {
    request: {
      receiptId: params.receiptId, idempotencyKey: params.idempotencyKey, sourceKind: 'FREE_RECEIPT',
      sourceRefId: params.cari.id, receiptPrefix: 'MK-SRB', nowIso: params.nowIso, lines, extraOps,
      description: `Serbest mal kabulü (${params.cari.name})`
    },
    summaryLines
  };
}
