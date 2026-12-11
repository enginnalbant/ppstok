import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../../core/state/app-store.service';
import { AppUiService } from '../../../../core/state/app-ui.service';
import type { StokKarti } from '../../../../models';
import { encodeShortBarcode, generateBarcodeSvgBars } from '../../engines/barcode-engine.utils';
import { resolveLabelReading, type LabelMatchResult } from '../../engines/barcode-label-ocr.utils';
import { BarcodeScannerService } from '../../services/barcode-scanner.service';
import { InventoryEngineService } from '../../services/inventory-engine.service';

@Component({
  selector: 'app-inv-barcode-panel',
  imports: [FormsModule, MatIconModule],
  templateUrl: './inv-barcode-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvBarcodePanelComponent {
  readonly engine = inject(InventoryEngineService);
  readonly scanner = inject(BarcodeScannerService);
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);

  readonly previewCode = input<string>('ST-101');
  readonly scannedPart = output<{ partId: string; code: string }>();
  readonly scannedLocation = output<string>();

  readonly barcodeInput = signal<string>('');
  readonly copied = signal<boolean>(false);
  readonly lastLabelMatch = signal<LabelMatchResult | null>(null);
  readonly missingDraft = signal<{ productCode: string; productName: string; barcode: string } | null>(null);
  readonly savingMissing = signal<boolean>(false);

  readonly previewBarcodeText = computed(() =>
    encodeShortBarcode(this.engine.settings().barcodePrefix, 'PA', this.previewCode() || 'ST-101')
  );
  readonly barcodeSvg = computed(() => generateBarcodeSvgBars(this.previewBarcodeText()));

  runLookup(): void {
    const raw = this.barcodeInput().trim();
    if (!raw) return;
    const labelRes = resolveLabelReading({ productCodeText: raw, barcodeValue: raw }, this.store.stokKartlari(), this.engine.settings().barcodePrefix);
    this.lastLabelMatch.set(labelRes);
    if (labelRes.matched && labelRes.part) {
      this.missingDraft.set(null);
      this.scannedPart.emit({ partId: labelRes.part.id, code: labelRes.part.productCode });
      return;
    }
    const res = this.engine.scanBarcode(raw);
    if (res.location) {
      this.missingDraft.set(null);
      this.scannedLocation.emit(res.location.id);
      return;
    }
    const code = labelRes.detectedProductCode || raw;
    this.missingDraft.set({ productCode: code, productName: labelRes.detectedName || code, barcode: labelRes.detectedBarcode });
  }

  async onPhotoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    try {
      const read = await this.scanner.readLabelImageFile(file);
      const res = resolveLabelReading(
        { productCodeText: read.productCodeZoneText, ocrText: read.ocrText, barcodeValue: read.barcodeValue },
        this.store.stokKartlari(),
        this.engine.settings().barcodePrefix
      );
      this.lastLabelMatch.set(res);
      this.barcodeInput.set(res.detectedProductCode || res.detectedBarcode || '');
      if (res.matched && res.part) {
        this.missingDraft.set(null);
        this.scannedPart.emit({ partId: res.part.id, code: res.part.productCode });
      } else {
        const code = res.detectedProductCode || res.detectedBarcode || '';
        this.missingDraft.set({ productCode: code, productName: res.detectedName || code, barcode: res.detectedBarcode });
      }
    } finally {
      if (input) input.value = '';
    }
  }

  updateMissingDraft(patch: Partial<{ productCode: string; productName: string; barcode: string }>): void {
    const cur = this.missingDraft();
    if (cur) this.missingDraft.set({ ...cur, ...patch });
  }

  async confirmAddMissing(): Promise<void> {
    const d = this.missingDraft();
    if (!d || !d.productCode.trim() || this.savingMissing()) return;
    this.savingMissing.set(true);
    try {
      const card: StokKarti = {
        id: 'stk_brc_' + Math.random().toString(36).substring(2, 11),
        productCode: d.productCode.trim(),
        productName: (d.productName || d.productCode).trim(),
        barcode: d.barcode.trim() || undefined,
        unit: 'Adet', safetyStock: 0, initialQty: 0,
        notes: `[Barkod Paneli ${this.ui.todayIsoDate}]: Eşleşmeyen ürün kullanıcı onayıyla eklendi.`
      };
      await this.store.db.saveStok(card);
      this.missingDraft.set(null);
      this.lastLabelMatch.set({
        matched: true, part: card, matchedBy: 'product_code',
        detectedProductCode: card.productCode, detectedBarcode: card.barcode || '', detectedName: card.productName,
        candidates: [card.productCode], summary: `Yeni stok kartı oluşturuldu: ${card.productCode} — ${card.productName}`
      });
      this.engine.notify('success', `Yeni stok kartı eklendi: ${card.productCode}`);
      this.scannedPart.emit({ partId: card.id, code: card.productCode });
    } finally {
      this.savingMissing.set(false);
    }
  }

  fillPreviewBarcode(): void { this.barcodeInput.set(this.previewBarcodeText()); this.runLookup(); }

  copyBarcode(): void {
    const code = this.previewBarcodeText();
    if (typeof navigator !== 'undefined' && navigator.clipboard) void navigator.clipboard.writeText(code);
    this.copied.set(true);
    this.engine.notify('success', `Barkod kopyalandı: ${code}`);
    setTimeout(() => this.copied.set(false), 1800);
  }
}
