import { Injectable, inject, signal } from '@angular/core';
import { AppStoreService } from '../../../core/state/app-store.service';
import { PlannedOrder, PlannedOrderItem } from '../../../models';
import { PlannedOrdersService } from './planned-orders.service';

export interface VendorQuoteState {
  name: string;
  prices: Record<string, number | null>;
}

@Injectable({ providedIn: 'root' })
export class QuoteWizardService {
  private readonly store = inject(AppStoreService);
  private readonly planned = inject(PlannedOrdersService);

  readonly isQuoteWizardOpen = signal<boolean>(false);
  readonly quoteItems = signal<PlannedOrderItem[]>([]);
  readonly wizardQuotes = signal<Record<string, { supplier: string; price: number; date: string }[]>>({});
  readonly vendor1 = signal<VendorQuoteState>({ name: '', prices: {} });
  readonly vendor2 = signal<VendorQuoteState>({ name: '', prices: {} });
  readonly vendor3 = signal<VendorQuoteState>({ name: '', prices: {} });

  get activeQuoteGroup() {
    return this.planned.activeQuoteGroup;
  }

  openQuoteWizard(pl: PlannedOrder, event?: Event): void {
    event?.stopPropagation();
    this.planned.activeQuoteGroup.set(pl);
    this.quoteItems.set(pl.items);
    this.vendor1.set({ name: '', prices: {} });
    this.vendor2.set({ name: '', prices: {} });
    this.vendor3.set({ name: '', prices: {} });
    this.isQuoteWizardOpen.set(true);
  }

  updateVendorName(index: number, name: string): void {
    if (index === 1) this.vendor1.update(v => ({ ...v, name }));
    if (index === 2) this.vendor2.update(v => ({ ...v, name }));
    if (index === 3) this.vendor3.update(v => ({ ...v, name }));
  }

  updateVendorPrice(index: number, itemId: string, priceStr: string): void {
    const price = priceStr ? parseFloat(priceStr) : null;
    if (index === 1) this.vendor1.update(v => ({ ...v, prices: { ...v.prices, [itemId]: price } }));
    if (index === 2) this.vendor2.update(v => ({ ...v, prices: { ...v.prices, [itemId]: price } }));
    if (index === 3) this.vendor3.update(v => ({ ...v, prices: { ...v.prices, [itemId]: price } }));
  }

  isBestPrice(itemId: string, vendorIndex: number): boolean {
    const prices = [
      { idx: 1, val: this.vendor1().prices[itemId] },
      { idx: 2, val: this.vendor2().prices[itemId] },
      { idx: 3, val: this.vendor3().prices[itemId] }
    ].filter(p => p.val !== null && p.val !== undefined && p.val > 0);

    if (prices.length === 0) return false;
    const min = Math.min(...prices.map(p => p.val!));
    const current = prices.find(p => p.idx === vendorIndex);
    return current ? current.val === min : false;
  }

  getQuoteVendorSubtotal(vendorIndex: number): number {
    const vendor = vendorIndex === 1 ? this.vendor1() : vendorIndex === 2 ? this.vendor2() : this.vendor3();
    return this.quoteItems().reduce((total, item) => {
      const val = vendor.prices[item.id];
      return val !== null && val !== undefined && val > 0 ? total + val : total;
    }, 0);
  }

  getQuoteVendorBestCount(vendorIndex: number): number {
    const vendor = vendorIndex === 1 ? this.vendor1() : vendorIndex === 2 ? this.vendor2() : this.vendor3();
    return this.quoteItems().reduce((count, item) => {
      const val = vendor.prices[item.id];
      return val !== null && val !== undefined && val > 0 && this.isBestPrice(item.id, vendorIndex) ? count + 1 : count;
    }, 0);
  }

  saveQuotes(): void {
    const v1 = this.vendor1();
    const v2 = this.vendor2();
    const v3 = this.vendor3();
    const activeGroup = this.planned.activeQuoteGroup();
    if (!activeGroup) return;

    const updated = this.store.plannedOrders().map(p => {
      if (p.id !== activeGroup.id) return p;

      const updatedItems = p.items.map(item => {
        const validPrices = [
          { supplier: v1.name, price: v1.prices[item.id] },
          { supplier: v2.name, price: v2.prices[item.id] },
          { supplier: v3.name, price: v3.prices[item.id] }
        ].filter(
          v => v.price !== null && v.price !== undefined && v.price > 0 && v.supplier.trim() !== ''
        ) as { supplier: string; price: number }[];

        if (validPrices.length === 0) return item;

        const best = [...validPrices].sort((a, b) => a.price - b.price)[0];
        return {
          ...item,
          price: best.price,
          quotes: validPrices,
          targetCariId: this.store.cariler().find(c => c.name.toLowerCase() === best.supplier.toLowerCase())?.id || ''
        };
      });

      return {
        ...p,
        items: updatedItems,
        stage: 'Onay Bekliyor' as const,
        notes: `[Teklif Karşılaştırma] ${updatedItems.length} kalem için teklifler güncellendi. ` + (p.notes || '')
      };
    });

    this.store.db.savePlannedOrders(updated);
    this.isQuoteWizardOpen.set(false);
  }
}
