import { Injectable, computed, inject, signal } from '@angular/core';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { CariFasonFiyat, CariFasonFiyatHistory } from '../../../models';

@Injectable({ providedIn: 'root' })
export class FasonPricingService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);

  // Price List Panel Filters & Inline Edit State
  readonly priceListSearchQuery = signal<string>('');
  readonly priceListCariFilter = signal<string>('');
  readonly expandedPriceHistoryKey = signal<string | null>(null);

  readonly editingPriceKey = signal<string | null>(null);
  readonly editingPriceId = this.editingPriceKey;
  readonly editingPriceValue = signal<number>(0);
  readonly editingPriceCurrency = signal<'₺' | '$' | '€'>('₺');
  readonly editingPriceNote = signal<string>('');

  // Price List Wizard Modal State
  readonly isPriceListWizardOpen = signal<boolean>(false);
  readonly priceListWizardStep = signal<number>(1);
  readonly wizardSelectedCariId = signal<string | null>(null);
  readonly wizardSelectedStockIds = signal<string[]>([]);
  readonly wizardPrices = signal<Record<string, number>>({});
  readonly wizardCurrency = signal<'₺' | '$' | '€'>('₺');
  readonly wizardSearchQuery = signal<string>('');

  readonly filteredCariFasonFiyatlar = computed(() => {
    let list = this.store.cariFasonFiyatlar();
    const query = this.priceListSearchQuery().toLowerCase().trim();
    const subId = this.priceListCariFilter();
    if (subId) list = list.filter(f => f.cariId === subId);
    if (query) {
      list = list.filter(
        f =>
          f.cariName.toLowerCase().includes(query) ||
          f.productName.toLowerCase().includes(query) ||
          f.productCode.toLowerCase().includes(query)
      );
    }
    return list;
  });

  readonly filteredWizardStocks = computed(() => {
    const query = this.wizardSearchQuery().toLowerCase();
    if (!query) return this.store.stokKartlari();
    return this.store.stokKartlari().filter(
      st => st.productName.toLowerCase().includes(query) || st.productCode.toLowerCase().includes(query)
    );
  });

  startEditingPrice(fiyat: CariFasonFiyat, event?: Event): void {
    event?.stopPropagation();
    this.editingPriceKey.set(fiyat.id);
    this.editingPriceValue.set(fiyat.price);
    this.editingPriceCurrency.set(fiyat.currency);
    this.editingPriceNote.set('');
  }

  async saveEditedPrice(fiyat: CariFasonFiyat, event?: Event): Promise<void> {
    event?.stopPropagation();
    const priceVal = this.editingPriceValue();
    const curVal = this.editingPriceCurrency();
    const noteVal = this.editingPriceNote().trim() || 'Manuel fiyat düzenlendi.';
    const today = this.ui.todayIsoDate;
    const updatedHistory: CariFasonFiyatHistory[] = [
      ...(fiyat.history || []),
      { price: priceVal, currency: curVal, date: today, note: noteVal }
    ].slice(-50);
    await this.store.db.saveCariFasonFiyat({
      ...fiyat,
      price: priceVal,
      currency: curVal,
      lastUpdated: today,
      history: updatedHistory
    });
    this.editingPriceKey.set(null);
    alert('Birim fiyat başarıyla güncellendi ve geçmişe kaydedildi.');
  }

  async deleteCariFasonFiyat(id: string): Promise<void> {
    await this.store.db.deleteCariFasonFiyat(id);
  }

  togglePriceHistory(id: string): void {
    this.expandedPriceHistoryKey.set(this.expandedPriceHistoryKey() === id ? null : id);
  }

  openPriceListWizard(): void {
    this.wizardSelectedCariId.set(null);
    this.wizardSelectedStockIds.set([]);
    this.wizardPrices.set({});
    this.priceListWizardStep.set(1);
    this.wizardSearchQuery.set('');
    this.isPriceListWizardOpen.set(true);
  }

  closePriceListWizard(): void {
    this.isPriceListWizardOpen.set(false);
  }

  toggleStockSelectionForWizard(stockId: string): void {
    this.wizardSelectedStockIds.update(ids => {
      if (ids.includes(stockId)) return ids.filter(id => id !== stockId);
      const cariId = this.wizardSelectedCariId();
      const stock = this.store.stokKartlari().find(s => s.id === stockId);
      if (cariId && stock) {
        const existing = this.store.cariFasonFiyatlar().find(f => f.id === `${cariId}_${stock.productCode}`);
        if (existing) this.updateWizardPrice(stockId, existing.price.toString());
      }
      return [...ids, stockId];
    });
  }

  getStockName(stockId: string): string {
    return this.store.stokKartlari().find(s => s.id === stockId)?.productName || '';
  }

  updateWizardPrice(stockId: string, price: string): void {
    this.wizardPrices.update(prev => ({ ...prev, [stockId]: parseFloat(price) }));
  }

  async savePriceList(): Promise<void> {
    const cari = this.store.cariler().find(c => c.id === this.wizardSelectedCariId());
    if (!cari) return;
    const today = this.ui.todayIsoDate;
    const currency = this.wizardCurrency();

    const batchItems: CariFasonFiyat[] = [];
    for (const stockId of this.wizardSelectedStockIds()) {
      const stock = this.store.stokKartlari().find(s => s.id === stockId);
      if (!stock) continue;
      const price = this.wizardPrices()[stockId] || 0;
      const id = `${cari.id}_${stock.productCode}`;
      const existing = this.store.cariFasonFiyatlar().find(f => f.id === id);
      const historyRecord: CariFasonFiyatHistory = { price, currency, date: today, note: 'Fiyat Listesi Sihirbazı' };

      batchItems.push(
        existing
          ? { ...existing, price, currency, lastUpdated: today, history: [...(existing.history || []), historyRecord].slice(-50) }
          : {
              id,
              cariId: cari.id,
              cariName: cari.name,
              productCode: stock.productCode,
              productName: stock.productName,
              price,
              currency,
              lastUpdated: today,
              history: [historyRecord]
            }
      );
    }
    if (batchItems.length > 0) await this.store.db.saveCariFasonFiyatlar(batchItems);
    this.closePriceListWizard();
  }
}
