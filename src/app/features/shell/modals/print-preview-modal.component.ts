import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AppUiService } from '../../../core/state/app-ui.service';

@Component({
  selector: 'app-print-preview-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (ui.activePrintType()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
        <div class="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 space-y-5">
          <div class="flex items-center justify-between border-b border-slate-200 pb-3 no-print">
            <div>
              <h3 class="text-sm font-bold text-slate-900">Yazdırma Önizleme</h3>
              <p class="text-xs text-slate-500">{{ ui.activePrintData()?.cariName || 'Belge' }}</p>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" (click)="ui.triggerPrint()"
                      class="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                Yazdır
              </button>
              <button type="button" (click)="ui.closePrintModal()"
                      class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                Kapat
              </button>
            </div>
          </div>

          @if (ui.activePrintType() === 'siparis' && ui.activePrintData()?.order; as order) {
            <div class="space-y-4 text-xs text-slate-800">
              <div class="flex justify-between border-b border-slate-100 pb-3">
                <div>
                  <div class="text-base font-bold text-slate-900">SATINALMA SİPARİŞ FORMU</div>
                  <div class="text-slate-500">Sipariş No: {{ order.orderNo }}</div>
                </div>
                <div class="text-right">
                  <div class="font-semibold">{{ ui.activePrintData()?.cariName }}</div>
                  <div class="text-slate-500">Tarih: {{ order.date }}</div>
                </div>
              </div>
              <table class="w-full border-collapse text-left">
                <thead>
                  <tr class="border-b border-slate-200 text-[11px] text-slate-500">
                    <th class="py-2">Stok Kodu</th>
                    <th class="py-2">Ürün Adı</th>
                    <th class="py-2 text-right">Miktar</th>
                    <th class="py-2 text-right">Birim Fiyat</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of order.items || []; track item.id) {
                    <tr class="border-b border-slate-100">
                      <td class="py-2 font-mono">{{ item.productCode }}</td>
                      <td class="py-2">{{ item.productName }}</td>
                      <td class="py-2 text-right font-mono">{{ item.quantity }}</td>
                      <td class="py-2 text-right font-mono">{{ item.price }} {{ order.currency || '₺' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }

          @if (ui.activePrintType() === 'mutabakat' && ui.activePrintData()?.record; as rec) {
            <div class="space-y-4 text-xs text-slate-800">
              <div class="text-base font-bold text-slate-900">CARİ MUTABAKAT MEKTUBU</div>
              <div class="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-4">
                <div><span class="text-slate-500">Cari:</span> <strong>{{ ui.activePrintData()?.cariName }}</strong></div>
                <div><span class="text-slate-500">Dönem:</span> <strong>{{ rec.period }}</strong></div>
                <div><span class="text-slate-500">Bizdeki Bakiye:</span> <strong>{{ rec.ourBalance }}</strong></div>
                <div><span class="text-slate-500">Durum:</span> <strong>{{ rec.status }}</strong></div>
              </div>
              @if (rec.notes) {
                <p class="text-slate-600">{{ rec.notes }}</p>
              }
            </div>
          }
        </div>
      </div>
    }
  `
})
export class PrintPreviewModalComponent {
  readonly ui = inject(AppUiService);
}
