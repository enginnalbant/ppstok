import { Injectable, inject, signal } from '@angular/core';
import type { Siparis } from '../../../models';
import { AppStoreService } from '../../../core/state/app-store.service';

@Injectable({ providedIn: 'root' })
export class OrderWizardService {
  readonly store = inject(AppStoreService);

  readonly showSiparisWizard = signal<boolean>(false);
  readonly wizardCariId = signal<string>('');
  readonly wizardProductCode = signal<string>('');
  readonly wizardQty = signal<number>(100);
  readonly wizardPrice = signal<number>(0);
  readonly wizardCurrency = signal<'₺' | '$' | '€'>('₺');
  readonly wizardVade = signal<number>(30);
  readonly wizardNotes = signal<string>('Sipariş Sihirbazı ile hızlı oluşturuldu.');

  onWizardProductChange(code: string): void {
    this.wizardProductCode.set(code);
    const stock = this.store.stokKartlari().find(s => s.productCode === code);
    if (stock) {
      this.wizardPrice.set(stock.purchasePrice || 0);
      if (stock.targetCariId) {
        this.wizardCariId.set(stock.targetCariId);
      }
    }
  }

  async submitWizardOrder(): Promise<void> {
    const cariId = this.wizardCariId();
    const productCode = this.wizardProductCode();
    const qty = this.wizardQty();
    const price = this.wizardPrice();
    const cur = this.wizardCurrency();
    const vade = this.wizardVade();
    const notes = this.wizardNotes();

    if (!cariId) {
      alert('Lütfen bir Cari Tedarikçi seçin.');
      return;
    }
    if (!productCode) {
      alert('Lütfen bir Ürün seçin.');
      return;
    }
    if (qty <= 0) {
      alert("Sipariş miktarı 0'dan büyük olmalıdır.");
      return;
    }

    const stock = this.store.stokKartlari().find(s => s.productCode === productCode);
    if (!stock) return;

    const newSip: Siparis = {
      id: 's_' + Date.now().toString(),
      cariId,
      date: new Date().toISOString().split('T')[0],
      orderNo: 'SIP-WIZ-' + Math.floor(1000 + Math.random() * 9000).toString(),
      vadeDays: vade || null,
      currency: cur,
      notes,
      items: [
        {
          id: 'item_' + Date.now().toString() + '_0',
          productCode: stock.productCode,
          productName: stock.productName,
          quantity: qty,
          price,
          vatRate: 20,
          deliveries: []
        }
      ]
    };

    await this.store.db.saveSiparis(newSip);

    this.wizardProductCode.set('');
    this.wizardQty.set(100);
    this.wizardPrice.set(0);
    this.showSiparisWizard.set(false);
  }
}
