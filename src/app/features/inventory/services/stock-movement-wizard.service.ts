import { Injectable, computed, inject, signal } from '@angular/core';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import type { StockReceipt, StokHareketiType, StokKarti } from '../../../models';
import type { LabelMatchMethod, LabelReadingInput } from '../engines/barcode-label-ocr.utils';
import {
  evaluateReceiptDraftLines, extractMaxReceiptSeq, formatIstanbulDateTime, formatReceiptNumber,
  type WizardDraftLine, type WizardMovementChoice
} from '../engines/stock-receipt-eval.utils';
import { buildAtomicReceiptCommit } from '../engines/stock-receipt-planner.utils';
import { InventoryEventBusService } from '../events/inventory-event-bus.service';
import { BarcodeScannerService } from './barcode-scanner.service';
import { InventoryDashboardService } from './inventory-dashboard.service';
import { InventoryEngineService } from './inventory-engine.service';

export interface MissingScanDraft {
  productCode: string;
  productName: string;
  barcode: string;
  unit: string;
}

@Injectable({ providedIn: 'root' })
export class StockMovementWizardService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);
  private readonly engine = inject(InventoryEngineService);
  private readonly dash = inject(InventoryDashboardService);
  private readonly eventBus = inject(InventoryEventBusService);
  readonly scanner = inject(BarcodeScannerService);

  readonly isOpen = signal<boolean>(false);
  readonly currentStep = signal<1 | 2 | 3 | 4>(1);
  readonly movementType = signal<WizardMovementChoice>('Giriş');
  readonly selectedItems = signal<WizardDraftLine[]>([]);
  readonly selectionMethod = signal<'manual' | 'search' | 'scanner'>('manual');
  readonly description = signal<string>('');
  readonly receiptId = signal<string>('');
  readonly idempotencyKey = signal<string>('');
  readonly transactionIsoDate = signal<string>('');
  readonly transactionDateOnly = signal<string>('');
  readonly transactionDisplayDate = signal<string>('');
  readonly saving = signal<boolean>(false);
  readonly submitError = signal<string | null>(null);
  readonly scanCount = signal<number>(0);
  readonly lastScannedPart = signal<StokKarti | null>(null);
  readonly scanFeedback = signal<{ kind: 'success' | 'unknown' | 'info'; code: string; barcode?: string; matchedBy?: LabelMatchMethod; message: string } | null>(null);
  readonly pendingMissingScan = signal<MissingScanDraft | null>(null);

  readonly previewReceiptNumber = computed<string>(() => {
    const year = new Date().getFullYear();
    const maxSeq = extractMaxReceiptSeq(year, this.store.invDb.stockReceipts(), this.store.stokHareketleri(), this.store.invDb.inventoryCounters());
    return formatReceiptNumber(year, maxSeq + 1);
  });

  readonly evaluation = computed(() =>
    evaluateReceiptDraftLines(this.movementType(), this.selectedItems(), this.store.stokKartlari(), this.engine.settings())
  );

  open(initialType: WizardMovementChoice = 'Giriş', preselectPart?: StokKarti): void {
    this.scanner.stop();
    const dt = formatIstanbulDateTime();
    const uid = `${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
    this.receiptId.set(`rc_${uid}`); this.idempotencyKey.set(`idem_rc_${uid}`);
    this.transactionIsoDate.set(dt.iso); this.transactionDateOnly.set(dt.dateOnly); this.transactionDisplayDate.set(dt.displayDateTime);
    this.movementType.set(initialType === 'Transfer' ? 'Giriş' : initialType);
    this.selectedItems.set(preselectPart ? [{ part: preselectPart, quantity: initialType === 'Düzeltme' ? preselectPart.initialQty || 0 : 1 }] : []);
    this.selectionMethod.set('manual'); this.description.set(''); this.submitError.set(null);
    this.scanFeedback.set(null); this.pendingMissingScan.set(null); this.lastScannedPart.set(null); this.scanCount.set(0);
    this.currentStep.set(preselectPart ? 2 : 1); this.isOpen.set(true);
  }

  requestClose(): void {
    if (this.saving()) return;
    this.scanner.stop();
    if (this.selectedItems().length > 0) {
      this.ui.showConfirm('Sihirbazı Kapat', 'Seçili ürünler henüz kaydedilmedi. Sihirbazı kapatmak istediğinize emin misiniz?', () => this.forceClose(), 'Evet, Kapat', 'Devam Et');
      return;
    }
    this.forceClose();
  }

  forceClose(): void { this.scanner.stop(); this.isOpen.set(false); this.submitError.set(null); this.pendingMissingScan.set(null); }

  setStep(step: 1 | 2 | 3 | 4): void {
    if (step !== 2) this.scanner.stop();
    if ((step > 1 && this.movementType() === 'Transfer') || (step > 2 && this.selectedItems().length === 0)) return;
    this.submitError.set(null); this.currentStep.set(step);
  }

  setMovementType(next: WizardMovementChoice): void {
    if (next === 'Transfer') return;
    const prev = this.movementType();
    this.movementType.set(next);
    if (next === 'Düzeltme' && prev !== 'Düzeltme') {
      this.selectedItems.update(items => items.map(it => ({ ...it, quantity: it.part.initialQty || 0 })));
    } else if (next !== 'Düzeltme' && prev === 'Düzeltme') {
      this.selectedItems.update(items => items.map(it => ({ ...it, quantity: it.quantity > 0 ? it.quantity : 1 })));
    }
  }

  setSelectionMethod(method: 'manual' | 'search' | 'scanner'): void {
    if (method !== 'scanner') this.scanner.stop();
    this.selectionMethod.set(method);
  }

  addOrIncrementProduct(part: StokKarti, delta = 1): void {
    if (part.archived) return;
    this.selectedItems.update(items => {
      const idx = items.findIndex(i => i.part.id === part.id);
      if (idx >= 0) return items.map((it, i) => (i === idx ? { ...it, part, quantity: Math.max(0, it.quantity + delta) } : it));
      return [...items, { part, quantity: this.movementType() === 'Düzeltme' ? part.initialQty || 0 : Math.max(1, delta) }];
    });
  }

  setProductQuantity(partId: string, rawQty: number): void {
    const qty = Number.isFinite(rawQty) ? rawQty : 0;
    this.selectedItems.update(items => items.map(i => (i.part.id === partId ? { ...i, quantity: qty } : i)));
  }

  removeProduct(partId: string): void { this.selectedItems.update(items => items.filter(i => i.part.id !== partId)); }

  hasDirectLabelMatch(rawCode: string): boolean {
    const res = this.scanner.resolveDualLabel({ productCodeText: rawCode, barcodeValue: rawCode }, this.store.stokKartlari(), this.engine.settings().barcodePrefix);
    return res.matched;
  }

  appendScanNotice(notice: string): void {
    this.scanFeedback.update(cur => (cur ? { ...cur, message: `${cur.message} (${notice})` } : { kind: 'info', code: '', matchedBy: 'none', message: notice }));
  }

  handleScannedCode(rawCode: string): void {
    const clean = rawCode.trim();
    if (!clean) return;
    this.handleLabelReading({ productCodeText: clean, barcodeValue: clean });
  }

  handleLabelReading(reading: LabelReadingInput): void {
    const res = this.scanner.resolveDualLabel(reading, this.store.stokKartlari(), this.engine.settings().barcodePrefix);
    if (!res.matched || !res.part) {
      const code = res.detectedProductCode || res.detectedBarcode || (reading.productCodeText || '').trim();
      this.pendingMissingScan.set({ productCode: code, productName: res.detectedName || code, barcode: res.detectedBarcode, unit: 'Adet' });
      this.scanFeedback.set({ kind: 'unknown', code, barcode: res.detectedBarcode, matchedBy: 'none', message: res.summary });
      return;
    }
    this.pendingMissingScan.set(null);
    this.addOrIncrementProduct(res.part, 1);
    this.scanCount.update(c => c + 1);
    this.lastScannedPart.set(res.part);
    this.scanFeedback.set({ kind: 'success', code: res.part.productCode, barcode: res.detectedBarcode, matchedBy: res.matchedBy, message: `${res.summary} (+1 ${res.part.unit})` });
  }

  async confirmAddMissingScannedPart(draft: MissingScanDraft): Promise<void> {
    const productCode = draft.productCode.trim();
    const productName = (draft.productName || productCode).trim();
    if (!productCode) return;
    const newCard: StokKarti = {
      id: 'stk_scan_' + Math.random().toString(36).substring(2, 11),
      productCode, productName,
      barcode: draft.barcode.trim() || undefined,
      unit: draft.unit.trim() || 'Adet',
      safetyStock: 0, initialQty: 0,
      notes: `[Barkod/Etiket Okuyucu ${this.ui.todayIsoDate}]: Eşleşmeyen ürün kullanıcı onayıyla eklendi.`
    };
    await this.store.db.saveStok(newCard);
    this.pendingMissingScan.set(null);
    this.addOrIncrementProduct(newCard, 1);
    this.scanCount.update(c => c + 1);
    this.lastScannedPart.set(newCard);
    this.scanFeedback.set({ kind: 'success', code: newCard.productCode, barcode: newCard.barcode, matchedBy: 'product_code', message: `Yeni stok kartı oluşturuldu ve listeye eklendi: ${newCard.productCode} — ${newCard.productName}` });
    this.engine.notify('success', `Yeni stok kartı eklendi: ${newCard.productCode}`);
  }

  dismissMissingScan(): void { this.pendingMissingScan.set(null); }

  async saveReceipt(): Promise<StockReceipt | null> {
    if (this.saving()) return null;
    if (!this.evaluation().canSubmit) { this.submitError.set(this.evaluation().blockReason || 'Lütfen geçersiz satırları düzeltin.'); return null; }
    this.saving.set(true); this.submitError.set(null); this.scanner.stop();
    try {
      const year = new Date().getFullYear();
      const dt = formatIstanbulDateTime();
      const drafts = this.selectedItems();
      const defLoc = this.engine.locations()[0]?.id || 'loc_wh1_a1';
      const defWh = this.engine.warehouses()[0]?.id || 'wh_merkez';
      const fallbackSeq = extractMaxReceiptSeq(year, this.store.invDb.stockReceipts(), this.store.stokHareketleri(), this.store.invDb.inventoryCounters());
      let committedReceipt: StockReceipt | null = null;
      let committedEvents: ReturnType<typeof buildAtomicReceiptCommit>['events'] = [];

      await this.store.invDb.executeReceiptTx({
        receiptId: this.receiptId(), year, fallbackSeq, partIds: drafts.map(d => d.part.id),
        stockItemIds: drafts.map(d => `si_${d.part.id}_${defLoc}`), nowIso: dt.iso,
        buildOps: (liveParts, liveStockItems, nextSeq) => {
          const built = buildAtomicReceiptCommit({
            receiptId: this.receiptId(), receiptNumber: formatReceiptNumber(year, nextSeq), choice: this.movementType() as StokHareketiType,
            drafts, description: this.description(), idempotencyKey: this.idempotencyKey(), nowIso: dt.iso, dateOnly: dt.dateOnly,
            displayDateTime: dt.displayDateTime, liveParts, liveStockItems, existingLedger: this.store.invDb.inventoryLedger(),
            settings: this.engine.settings(), defaultWarehouseId: defWh, defaultLocationId: defLoc
          });
          committedReceipt = built.receipt; committedEvents = built.events; return built.ops;
        }
      });

      if (committedEvents.length > 0) this.eventBus.emitMany(committedEvents, false);
      const saved = committedReceipt as StockReceipt | null;
      this.engine.notify('success', `${saved?.receiptNumber} numaralı fiş (${saved?.itemCount} kalem) atomik olarak kaydedildi.`);
      this.dash.refreshDashboard(); this.forceClose(); return saved;
    } catch (err) {
      this.submitError.set(`İşlem kaydedilemedi (tüm değişiklikler geri alındı): ${err instanceof Error ? err.message : String(err)}`);
      return null;
    } finally {
      this.saving.set(false);
    }
  }
}
