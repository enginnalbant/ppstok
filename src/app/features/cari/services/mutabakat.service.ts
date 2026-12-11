import { Injectable, computed, inject, signal } from '@angular/core';
import { CalendarEvent, MutabakatRecord } from '../../../models';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { wasmComputeMutabakat } from '../../../core/wasm/wasm-engine';
import type { CariStatement } from '../logic/cari-statements.utils';
import { CariService } from './cari.service';

@Injectable({ providedIn: 'root' })
export class MutabakatService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);
  private readonly cariService = inject(CariService);

  readonly selectedCariIdForMutabakat = signal<string | null>(null);
  readonly mutabakatDetailTab = signal<'financial' | 'operational'>('financial');
  readonly mutabakatSupplierBalance = signal<number | null>(null);
  readonly mutabakatNotesInput = signal<string>('');

  readonly cariStatements = this.cariService.cariStatements;
  readonly totalCariBalance = this.cariService.totalCariBalance;

  readonly selectedCariStatement = computed(() => {
    const id = this.selectedCariIdForMutabakat();
    if (!id) return null;
    return this.cariService.allCariStatements().find(s => s.id === id) || null;
  });

  readonly mutabikCariCount = computed(
    () => this.cariStatements().filter(s => s.totalBalance === 0).length
  );

  selectCariForMutabakat(statement: CariStatement): void {
    this.selectedCariIdForMutabakat.set(statement.id);
    const existing = this.store.mutabakatRecords().find(r => r.cariId === statement.id);
    const absBal = Math.abs(statement.totalBalance || 0);
    this.mutabakatSupplierBalance.set(existing ? existing.supplierBalance : absBal);
    this.mutabakatNotesInput.set(existing?.notes || '');
  }

  clearSelectedCari(): void {
    this.selectedCariIdForMutabakat.set(null);
  }

  openMutabakatModal(statement: CariStatement): void {
    this.selectCariForMutabakat(statement);
    this.ui.printCariMutabakat(statement);
  }

  printCariMutabakat(statement: CariStatement, event?: Event): void {
    this.ui.printCariMutabakat(statement, event);
  }

  async saveCariMutabakat(statement: CariStatement): Promise<void> {
    if (!statement) return;
    const ourBal = Number((statement.totalBalance || 0).toFixed(2));
    const supplierBal = Number((this.mutabakatSupplierBalance() ?? Math.abs(ourBal)).toFixed(2));
    const wasmRes = wasmComputeMutabakat(ourBal, supplierBal);
    const isMatched = wasmRes
      ? wasmRes.isReconciled
      : Math.abs(Math.abs(ourBal) - Math.abs(supplierBal)) < 0.01;
    const status: MutabakatRecord['status'] = isMatched ? 'MUTABIK' : 'FARK VAR';
    const existing = this.store.mutabakatRecords().find(r => r.cariId === statement.id);
    const record: MutabakatRecord = {
      id: existing ? existing.id : 'mut_' + statement.id + '_' + Date.now(),
      cariId: statement.id,
      period: this.ui.todayIsoDate.slice(0, 7),
      ourBalance: ourBal,
      supplierBalance: supplierBal,
      status,
      notes:
        this.mutabakatNotesInput().trim() ||
        (status === 'MUTABIK' ? 'Bakiye mutabık.' : 'Mutabakat farkı tespit edildi.'),
      updateDate: this.ui.todayIsoDate
    };
    await this.store.db.saveMutabakat(record);
    alert(`${statement.name} için mutabakat kaydı kaydedildi (${status}).`);
  }

  addCariPaymentToCalendar(statement: CariStatement, host?: any): void {
    if (!statement) return;
    if (host?.addCariPaymentToCalendar) {
      host.addCariPaymentToCalendar(statement);
      return;
    }
    const dueDate = statement.nextDueInfo?.dueDate || this.ui.todayIsoDate;
    const amount = statement.nextDueInfo?.amount || Math.abs(statement.totalBalance || 0);
    if (host?.eventFormTitle && host?.isEventModalOpen) {
      host.eventFormTitle.set(`Ödeme Vadesi: ${statement.name}`);
      host.eventFormDate?.set(dueDate);
      host.eventFormStartTime?.set('09:30');
      host.eventFormEndTime?.set('10:00');
      host.eventFormCategory?.set('Ödeme');
      host.eventFormNotes?.set(`Cari: ${statement.name} | Tutar: ${amount.toLocaleString('tr-TR')} ₺`);
      host.isEventModalOpen.set(true);
      return;
    }
    const event: CalendarEvent = {
      id: 'ev_' + Date.now(),
      title: `Ödeme Vadesi: ${statement.name}`,
      date: dueDate,
      startTime: '09:30',
      endTime: '10:00',
      category: 'Ödeme',
      notes: `Cari: ${statement.name} | Tutar: ${amount.toLocaleString('tr-TR')} ₺`
    };
    void this.store.db.saveEvent(event);
    alert(`${statement.name} ödeme vadesi takvime eklendi (${dueDate}).`);
  }
}
