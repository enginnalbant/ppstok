import { Injectable, inject, signal } from '@angular/core';
import type { AtomicWriteOperation } from '../../../core/database/firestore-helpers';
import { generatePlanningFormPdf } from '../../../core/pdf/planning-form-pdf.utils';
import { generatePlanningMatrixPdf } from '../../../core/pdf/planning-matrix-pdf.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import { PlannedOrder, PlannedOrderItem } from '../../../models';
import {
  buildApprovedVendorPlans,
  computeSelectedApprovalTotal,
  computeSupplierFormItems,
  extractGroupSuppliers
} from '../logic/approval-helpers.utils';
import { computeSmartAnalysisSelection } from '../logic/auto-reorder.utils';
import { buildRestoredRequisition } from '../logic/purchasing-builders.utils';
import { exportApprovalMatrixToExcel, exportSupplierFormToExcel } from '../logic/purchasing-export.utils';
import { PlannedOrdersService } from './planned-orders.service';

@Injectable({ providedIn: 'root' })
export class ApprovalWizardService {
  private readonly store = inject(AppStoreService);
  private readonly planned = inject(PlannedOrdersService);

  readonly isApprovalWizardOpen = signal<boolean>(false);
  readonly approvalWizardStep = signal<number>(1);
  readonly smartAnalysisMode = signal<'custom' | 'cheapest' | 'singleSupplier'>('cheapest');
  readonly selectedSupplierForForm = signal<string>('');
  readonly offerFormTerms = signal<string>(
    '1. Malzemeler orijinal ambalajında ve hasarsız olarak teslim edilecektir.\n2. Teslimat süresi onay tarihinden itibaren en geç 15 takvim günüdür.\n3. Ödeme, teslimatı takiben 45 günlük cari hesap kapaması ile yapılacaktır.'
  );
  readonly offerFormDeliveryDate = signal<string>(
    new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  readonly offerFormNotes = signal<string>(
    'Bu teklif analiz raporundaki veriler baz alınarak, Satın Alma Karar Destek yönetim kurulu yönergesine uygun olarak hazırlanmıştır.'
  );
  readonly activeApprovalGroup = signal<PlannedOrder | null>(null);
  readonly selectedQuotes = signal<Record<string, number>>({});

  openApprovalWizard(pl: PlannedOrder): void {
    this.activeApprovalGroup.set(pl);
    this.approvalWizardStep.set(1);
    this.smartAnalysisMode.set('cheapest');
    const defaults = computeSmartAnalysisSelection(pl, 'cheapest');
    this.selectedQuotes.set(defaults);

    const firstId = pl.items[0]?.id;
    const firstQuote = firstId ? pl.items[0]?.quotes?.[defaults[firstId] || 0] : undefined;
    this.selectedSupplierForForm.set(firstQuote ? firstQuote.supplier : '');
    this.isApprovalWizardOpen.set(true);
  }

  selectQuoteForItem(itemId: string, quoteIndex: number): void {
    this.selectedQuotes.update(v => ({ ...v, [itemId]: quoteIndex }));
    const q = this.activeApprovalGroup()?.items.find(i => i.id === itemId)?.quotes?.[quoteIndex];
    if (q) this.selectedSupplierForForm.set(q.supplier);
  }

  async removeApprovalItemToRequisitions(itemToRemove: PlannedOrderItem): Promise<void> {
    const activeGroup = this.activeApprovalGroup();
    if (!activeGroup) return;
    const today = new Date().toISOString().split('T')[0];
    const restored = buildRestoredRequisition(itemToRemove.productName, itemToRemove.productCode, itemToRemove.quantity, today);
    const remainingItems = activeGroup.items.filter(i => i.id !== itemToRemove.id);
    const ops: AtomicWriteOperation[] = [
      { colName: 'talepler', id: restored.id, data: restored as unknown as Record<string, unknown> }
    ];
    if (remainingItems.length === 0) {
      ops.push({ colName: 'plannedOrders', id: activeGroup.id, data: {}, mode: 'delete' });
      await this.store.db.commitAtomic(ops);
      this.isApprovalWizardOpen.set(false);
      this.activeApprovalGroup.set(null);
    } else {
      const updatedGroup = { ...activeGroup, items: remainingItems };
      ops.push({ colName: 'plannedOrders', id: updatedGroup.id, data: updatedGroup as unknown as Record<string, unknown> });
      await this.store.db.commitAtomic(ops);
      this.activeApprovalGroup.set(updatedGroup);
    }
  }

  applySmartAnalysisSelection(mode: 'cheapest' | 'singleSupplier'): void {
    const pl = this.activeApprovalGroup();
    if (!pl) return;
    this.smartAnalysisMode.set(mode);
    const newSelection = computeSmartAnalysisSelection(pl, mode);
    this.selectedQuotes.set(newSelection);

    const firstItemId = pl.items[0]?.id;
    const choiceIdx = firstItemId ? newSelection[firstItemId] : undefined;
    if (choiceIdx !== undefined && pl.items[0]?.quotes?.[choiceIdx]) {
      this.selectedSupplierForForm.set(pl.items[0].quotes[choiceIdx].supplier);
    }
  }

  getSelectedApprovalTotal(): number {
    return computeSelectedApprovalTotal(this.activeApprovalGroup(), this.selectedQuotes());
  }

  getApprovalPotentialSavingsPercent(): number {
    const pl = this.activeApprovalGroup();
    if (!pl) return 0;
    const originalTotal = this.planned.getPlannedOrderTotal(pl);
    return originalTotal === 0 ? 0 : ((originalTotal - this.getSelectedApprovalTotal()) / originalTotal) * 100;
  }

  getActiveGroupSuppliers(): string[] {
    return extractGroupSuppliers(this.activeApprovalGroup());
  }

  getSupplierFormItems(supplier: string) {
    return computeSupplierFormItems(this.activeApprovalGroup(), supplier, this.selectedQuotes());
  }

  getSupplierFormSubtotal(supplier: string): number {
    return this.getSupplierFormItems(supplier).reduce((sum, item) => sum + item.total, 0);
  }

  getSupplierFormVat(supplier: string): number {
    return this.getSupplierFormSubtotal(supplier) * 0.2;
  }

  getSupplierFormGrandTotal(supplier: string): number {
    return this.getSupplierFormSubtotal(supplier) * 1.2;
  }

  exportFormToExcel(supplier: string): void {
    exportSupplierFormToExcel(
      supplier,
      this.getSupplierFormItems(supplier),
      this.getSupplierFormSubtotal(supplier),
      this.getSupplierFormVat(supplier),
      this.getSupplierFormGrandTotal(supplier)
    );
  }

  exportMatrixToExcel(): void {
    const activeGroup = this.activeApprovalGroup();
    if (!activeGroup) return;
    exportApprovalMatrixToExcel(activeGroup, this.getActiveGroupSuppliers(), this.selectedQuotes(), this.getSelectedApprovalTotal());
  }

  async exportMatrixToPdf(): Promise<void> {
    const activeGroup = this.activeApprovalGroup();
    if (!activeGroup) return;
    const suppliers = Array.from(new Set(activeGroup.items.flatMap(it => (it.quotes || []).map(q => q.supplier).filter(Boolean))));
    await generatePlanningMatrixPdf({ activeGroup, suppliers, selectedQuotes: this.selectedQuotes() });
  }

  async exportFormToPdf(supplier: string): Promise<void> {
    const activeGroup = this.activeApprovalGroup();
    if (!supplier || !activeGroup) return;
    const items = this.getSupplierFormItems(supplier);
    if (items.length === 0) return;

    const subtotal = items.reduce((s, it) => s + it.total, 0);
    const vat = subtotal * 0.2;
    await generatePlanningFormPdf({ supplier, groupId: activeGroup.id, currency: activeGroup.currency, items, subtotal, vat, grandTotal: subtotal + vat });
  }

  async confirmFinalApprovals(): Promise<void> {
    const activeGroup = this.activeApprovalGroup();
    if (!activeGroup) return;
    const newlyApprovedPlans = buildApprovedVendorPlans(activeGroup, this.selectedQuotes(), this.store.cariler());
    const ops: AtomicWriteOperation[] = [
      ...newlyApprovedPlans.map(p => ({ colName: 'plannedOrders' as const, id: p.id, data: p as unknown as Record<string, unknown> })),
      { colName: 'plannedOrders', id: activeGroup.id, data: {}, mode: 'delete' }
    ];
    await this.store.db.commitAtomic(ops);
    this.isApprovalWizardOpen.set(false);
  }
}
