import type { InventoryOperationType, StockItem, StokKarti } from '../../models';
import { createDomainError } from './domain-errors.utils';
import { buildStockItemDocId, type StockCommandState } from './stock-receipt-command.types';
import type {
  StockLifecycleCommand,
  StockLifecycleKind,
  StockLifecycleLineInput
} from './stock-lifecycle-command.types';

export interface LifecycleLineMutation {
  readonly skipped: boolean;
  readonly nextTotal: number;
  readonly quantityDelta: number;
  readonly lineAbsQty: number;
  readonly opType: InventoryOperationType;
}

export function reqLifecycleText(value: string | undefined, field: string): string {
  const t = (value ?? '').trim();
  if (!t) throw createDomainError('VALIDATION_ERROR', `${field} alanı boş olamaz.`, { field });
  return t;
}

export function movementTypeForLifecycle(kind: StockLifecycleKind): 'Çıkış' | 'Transfer' | 'İade' | 'Düzeltme' {
  if (kind === 'ISSUE') return 'Çıkış';
  if (kind === 'TRANSFER') return 'Transfer';
  if (kind === 'RETURN') return 'İade';
  return 'Düzeltme';
}

export function validateLifecycleLines(cmd: StockLifecycleCommand): StockLifecycleLineInput[] {
  if (!Array.isArray(cmd.lines) || cmd.lines.length === 0) {
    throw createDomainError('VALIDATION_ERROR', 'Stok işlem fişinde en az bir satır bulunmalıdır.');
  }
  return cmd.lines.map((line, i) => {
    const partId = reqLifecycleText(line.partId, `lines[${i}].partId`);
    const productCode = reqLifecycleText(line.productCode, `lines[${i}].productCode`);
    const unit = reqLifecycleText(line.unit, `lines[${i}].unit`);
    const warehouseId = reqLifecycleText(line.warehouseId, `lines[${i}].warehouseId`);
    const locationId = reqLifecycleText(line.locationId, `lines[${i}].locationId`);
    if (cmd.kind === 'ADJUST') {
      if (line.countedQty === undefined || !Number.isFinite(line.countedQty) || line.countedQty < 0) {
        throw createDomainError('VALIDATION_ERROR', `Satır ${i + 1} sayım miktarı 0 veya daha büyük olmalıdır.`);
      }
    } else if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
      throw createDomainError('VALIDATION_ERROR', `Satır ${i + 1} miktarı 0'dan büyük olmalıdır.`);
    }
    if (cmd.kind === 'TRANSFER') {
      const tWh = reqLifecycleText(line.targetWarehouseId, `lines[${i}].targetWarehouseId`);
      const tLoc = reqLifecycleText(line.targetLocationId, `lines[${i}].targetLocationId`);
      if (tLoc === locationId && tWh === warehouseId) {
        throw createDomainError('VALIDATION_ERROR', 'Transfer kaynak ve hedef lokasyonu aynı olamaz.');
      }
      return { ...line, partId, productCode, unit, warehouseId, locationId, targetWarehouseId: tWh, targetLocationId: tLoc, notes: (line.notes ?? '').trim() };
    }
    return { ...line, partId, productCode, unit, warehouseId, locationId, notes: (line.notes ?? '').trim() };
  });
}

function makeSi(
  base: StockItem | undefined, part: StokKarti, scopeId: string,
  warehouseId: string, locationId: string, quantity: number, reservedQty: number, prefix: string, nowIso: string
): StockItem {
  return {
    id: buildStockItemDocId(part.id, locationId), inventoryScopeId: scopeId, partId: part.id,
    productCode: part.productCode, productName: part.productName, warehouseId, locationId,
    quantity, reservedQty, status: base?.status || 'OK', unitCost: base?.unitCost ?? part.purchasePrice ?? 0,
    barcode: base?.barcode || `${prefix}SI-${part.productCode}`, updatedAt: nowIso
  };
}

export function applyLifecycleLineMutation(
  kind: StockLifecycleKind,
  line: StockLifecycleLineInput,
  part: StokKarti,
  state: StockCommandState,
  siWork: Map<string, StockItem>,
  scopeId: string,
  prefix: string,
  nowIso: string
): LifecycleLineMutation {
  const srcId = buildStockItemDocId(part.id, line.locationId);
  const srcSi = siWork.get(srcId) ?? state.stockItems.get(srcId);
  if (srcSi?.inventoryScopeId && srcSi.inventoryScopeId !== scopeId) {
    throw createDomainError('SCOPE_VIOLATION', `Lokasyon aktif kapsamda değil: ${srcId}`);
  }
  const prevTotal = Number(part.initialQty ?? 0);
  const prevLoc = Number(srcSi?.quantity ?? 0);
  const prevRes = Number(srcSi?.reservedQty ?? 0);
  const avail = prevLoc - prevRes;
  const opType: InventoryOperationType = kind === 'RETURN' ? (line.returnDirection === 'CUSTOMER_IN' ? 'RECEIVE' : 'ISSUE') : kind;

  if (kind === 'ISSUE' || (kind === 'RETURN' && line.returnDirection !== 'CUSTOMER_IN')) {
    if (line.quantity > avail || prevTotal - line.quantity < 0) {
      throw createDomainError('INSUFFICIENT_STOCK', `Yetersiz kullanılabilir stok (${part.productCode}): kullanılabilir ${avail}, istenen ${line.quantity}.`);
    }
    siWork.set(srcId, makeSi(srcSi, part, scopeId, line.warehouseId, line.locationId, prevLoc - line.quantity, prevRes, prefix, nowIso));
    return { skipped: false, nextTotal: prevTotal - line.quantity, quantityDelta: -line.quantity, lineAbsQty: line.quantity, opType };
  }
  if (kind === 'RETURN' && line.returnDirection === 'CUSTOMER_IN') {
    siWork.set(srcId, makeSi(srcSi, part, scopeId, line.warehouseId, line.locationId, prevLoc + line.quantity, prevRes, prefix, nowIso));
    return { skipped: false, nextTotal: prevTotal + line.quantity, quantityDelta: line.quantity, lineAbsQty: line.quantity, opType };
  }
  if (kind === 'TRANSFER') {
    if (line.quantity > avail) {
      throw createDomainError('INSUFFICIENT_STOCK', `Transfer için yetersiz kullanılabilir stok (${part.productCode}): kullanılabilir ${avail}, istenen ${line.quantity}.`);
    }
    const dstId = buildStockItemDocId(part.id, line.targetLocationId!);
    const dstSi = siWork.get(dstId) ?? state.stockItems.get(dstId);
    if (dstSi?.inventoryScopeId && dstSi.inventoryScopeId !== scopeId) {
      throw createDomainError('SCOPE_VIOLATION', `Hedef lokasyon aktif kapsamda değil: ${dstId}`);
    }
    siWork.set(srcId, makeSi(srcSi, part, scopeId, line.warehouseId, line.locationId, prevLoc - line.quantity, prevRes, prefix, nowIso));
    siWork.set(dstId, makeSi(dstSi, part, scopeId, line.targetWarehouseId!, line.targetLocationId!, Number(dstSi?.quantity ?? 0) + line.quantity, Number(dstSi?.reservedQty ?? 0), prefix, nowIso));
    return { skipped: false, nextTotal: prevTotal, quantityDelta: 0, lineAbsQty: line.quantity, opType };
  }
  if (kind === 'RESERVE') {
    if (line.quantity > avail) {
      throw createDomainError('INSUFFICIENT_STOCK', `Rezervasyon için yetersiz kullanılabilir stok (${part.productCode}): kullanılabilir ${avail}, istenen ${line.quantity}.`);
    }
    siWork.set(srcId, makeSi(srcSi, part, scopeId, line.warehouseId, line.locationId, prevLoc, prevRes + line.quantity, prefix, nowIso));
    return { skipped: false, nextTotal: prevTotal, quantityDelta: 0, lineAbsQty: line.quantity, opType };
  }
  if (kind === 'RELEASE_RESERVE') {
    if (line.quantity > prevRes) {
      throw createDomainError('VALIDATION_ERROR', `Çözülecek rezervasyon mevcut rezervasyonu aşıyor (${part.productCode}): mevcut ${prevRes}, istenen ${line.quantity}.`);
    }
    siWork.set(srcId, makeSi(srcSi, part, scopeId, line.warehouseId, line.locationId, prevLoc, prevRes - line.quantity, prefix, nowIso));
    return { skipped: false, nextTotal: prevTotal, quantityDelta: 0, lineAbsQty: line.quantity, opType };
  }
  const counted = line.countedQty!;
  const delta = counted - prevLoc;
  if (delta === 0) return { skipped: true, nextTotal: prevTotal, quantityDelta: 0, lineAbsQty: 0, opType };
  if (counted < prevRes || prevTotal + delta < 0) {
    throw createDomainError('INSUFFICIENT_STOCK', `Sayım miktarı aktif rezervasyonun (${prevRes}) altına inemez (${part.productCode}).`);
  }
  siWork.set(srcId, makeSi(srcSi, part, scopeId, line.warehouseId, line.locationId, counted, prevRes, prefix, nowIso));
  return { skipped: false, nextTotal: prevTotal + delta, quantityDelta: delta, lineAbsQty: Math.abs(delta), opType };
}
