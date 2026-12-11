import { Injectable, computed, inject, signal } from '@angular/core';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { getElapsedDays } from '../../../core/domain/order-summary.utils';
import {
  isInternationalShipment as detectInternationalShipment,
  parseShipmentCsvPreview
} from '../../../core/import-export/csv-shipment-parser.utils';
import { JobShipment } from '../../../models';
import {
  buildNewShipment,
  buildUpdatedShipment,
  decodeCsvArrayBuffer,
  mergeShipmentImport
} from '../logic/shipment-import.utils';

@Injectable({ providedIn: 'root' })
export class ShipmentsService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);

  readonly jobShipments = this.store.jobShipments;

  readonly isShipmentModalOpen = signal<boolean>(false);
  readonly shipmentFormCarrierName = signal<string>('');
  readonly shipmentFormDriverName = signal<string>('');
  readonly shipmentFormDriverPhone = signal<string>('');
  readonly shipmentFormPlateNo = signal<string>('');
  readonly shipmentFormOrigin = signal<string>('');
  readonly shipmentFormDestination = signal<string>('');
  readonly shipmentFormCargoDetails = signal<string>('');
  readonly shipmentFormEstimatedDeliveryDate = signal<string>(new Date().toISOString().split('T')[0]);
  readonly shipmentFormNotes = signal<string>('');
  readonly editingShipment = signal<JobShipment | null>(null);
  readonly shipmentFormIsInternational = signal<boolean>(false);
  readonly shipmentFormActualDeliveryDate = signal<string>('');

  readonly newImportRecords = signal<JobShipment[]>([]);
  readonly duplicateImportRecords = signal<JobShipment[]>([]);
  readonly missingFromLatestImport = signal<JobShipment[]>([]);

  readonly shipmentWizardActiveMethod = signal<'excel' | 'manual'>('excel');
  readonly shipmentCsvPasteText = signal<string>('');
  readonly shipmentCsvParsedPreview = signal<JobShipment[]>([]);

  readonly overdueShipments = computed(() =>
    this.jobShipments()
      .filter(s => {
        if (s.status === 'Teslim Edildi' || s.status === 'İptal Edildi') return false;
        if (!s.createdAt) return false;
        return this.getElapsedDays(s.createdAt) >= 7;
      })
      .map(s => ({ shipment: s, diffDays: this.getElapsedDays(s.createdAt) }))
  );

  readonly yoldaCount = computed(() => this.jobShipments().filter(s => s.status === 'Yolda').length);
  readonly acikCount = computed(() => this.jobShipments().filter(s => s.status === 'Açık').length);
  readonly hazirlaniyorCount = computed(() => this.jobShipments().filter(s => s.status === 'Hazırlanıyor').length);
  readonly sevkEdildiCount = computed(
    () => this.jobShipments().filter(s => s.status === 'Sevk Edildi' || s.status === 'Yolda').length
  );
  readonly teslimEdildiCount = computed(() => this.jobShipments().filter(s => s.status === 'Teslim Edildi').length);

  isInternationalShipment(s: JobShipment): boolean {
    return detectInternationalShipment(s);
  }

  getElapsedDays(createdAtStr: string | undefined): number {
    return getElapsedDays(createdAtStr);
  }

  async toggleInternational(shipmentId: string): Promise<void> {
    const s = this.jobShipments().find(item => item.id === shipmentId);
    if (!s) return;
    await this.store.db.saveJobShipment({ ...s, isInternational: !this.isInternationalShipment(s) });
  }

  openNewShipmentModal(): void {
    this.editingShipment.set(null);
    this.shipmentFormCarrierName.set('');
    this.shipmentFormDriverName.set('');
    this.shipmentFormDriverPhone.set('');
    this.shipmentFormPlateNo.set('');
    this.shipmentFormOrigin.set('');
    this.shipmentFormDestination.set('');
    this.shipmentFormCargoDetails.set('');
    this.shipmentFormEstimatedDeliveryDate.set(this.ui.todayIsoDate);
    this.shipmentFormActualDeliveryDate.set('');
    this.shipmentFormIsInternational.set(false);
    this.shipmentFormNotes.set('');
    this.isShipmentModalOpen.set(true);
  }

  openEditShipmentModal(shipment: JobShipment): void {
    this.editingShipment.set(shipment);
    this.shipmentFormCarrierName.set(shipment.carrierName || '');
    this.shipmentFormDriverName.set(shipment.driverName || '');
    this.shipmentFormDriverPhone.set(shipment.driverPhone || '');
    this.shipmentFormPlateNo.set(shipment.plateNo || '');
    this.shipmentFormOrigin.set(shipment.origin || '');
    this.shipmentFormDestination.set(shipment.destination || '');
    this.shipmentFormCargoDetails.set(shipment.cargoDetails || '');
    this.shipmentFormEstimatedDeliveryDate.set(shipment.estimatedDeliveryDate || '');
    this.shipmentFormActualDeliveryDate.set(shipment.actualDeliveryDate || '');
    this.shipmentFormIsInternational.set(this.isInternationalShipment(shipment));
    this.shipmentFormNotes.set(shipment.notes || '');
    this.isShipmentModalOpen.set(true);
  }

  async saveShipment(): Promise<void> {
    const form = {
      carrierName: this.shipmentFormCarrierName(),
      driverName: this.shipmentFormDriverName(),
      driverPhone: this.shipmentFormDriverPhone(),
      plateNo: this.shipmentFormPlateNo(),
      origin: this.shipmentFormOrigin(),
      destination: this.shipmentFormDestination(),
      cargoDetails: this.shipmentFormCargoDetails(),
      estimatedDeliveryDate: this.shipmentFormEstimatedDeliveryDate(),
      actualDeliveryDate: this.shipmentFormActualDeliveryDate(),
      isInternational: this.shipmentFormIsInternational(),
      notes: this.shipmentFormNotes()
    };

    if (!form.carrierName.trim() || !form.origin.trim() || !form.destination.trim() || !form.cargoDetails.trim()) {
      alert('Lütfen Kargo Şirketi, Çıkış, Varış Noktası ve Yük Detayları alanlarını doldurunuz.');
      return;
    }

    const editItem = this.editingShipment();
    const record = editItem ? buildUpdatedShipment(editItem, form) : buildNewShipment(form);
    await this.store.db.saveJobShipment(record);

    this.isShipmentModalOpen.set(false);
    this.editingShipment.set(null);
  }

  deleteShipment(id: string): void {
    this.ui.showConfirm('Sevkiyatı Sil', 'Bu sevkiyat kaydını silmek istediğinize emin misiniz?', async () => {
      await this.store.db.deleteJobShipment(id);
    });
  }

  async updateShipmentStatus(id: string, status: JobShipment['status']): Promise<void> {
    const s = this.jobShipments().find(item => item.id === id);
    if (!s) return;
    const actualDeliveryDate = status === 'Teslim Edildi' ? this.ui.todayIsoDate : s.actualDeliveryDate;
    await this.store.db.saveJobShipment({ ...s, status, actualDeliveryDate });
  }

  async markAsDelivered(s: JobShipment): Promise<void> {
    await this.store.db.saveJobShipment({
      ...s,
      status: 'Teslim Edildi',
      actualDeliveryDate: this.ui.todayIsoDate
    });
  }

  onCsvFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const arrayBuffer = reader.result as ArrayBuffer | null;
      if (!arrayBuffer) return;
      const text = decodeCsvArrayBuffer(arrayBuffer);
      this.shipmentCsvPasteText.set(text);
      this.parseAndPreviewCsv(text);
    };
    reader.readAsArrayBuffer(file);
  }

  parseAndPreviewCsv(csvText: string): void {
    const res = parseShipmentCsvPreview(csvText, this.jobShipments(), item => this.isInternationalShipment(item));
    this.shipmentCsvParsedPreview.set(res.parsedRecords);
    this.newImportRecords.set(res.newRecords);
    this.duplicateImportRecords.set(res.duplicateRecords);
    this.missingFromLatestImport.set(res.missingRecords);
  }

  async applyShipmentWizardImport(): Promise<void> {
    const news = this.newImportRecords();
    const duplicates = this.duplicateImportRecords();
    const missing = this.missingFromLatestImport();

    if (news.length === 0 && duplicates.length === 0) {
      alert('İçe aktarılacak geçerli kayıt bulunamadı.');
      return;
    }

    const finalResult = mergeShipmentImport(this.jobShipments(), news, duplicates);
    await this.store.db.saveJobShipments(finalResult);

    let msg = `${news.length} yeni sevkiyat kaydı başarıyla eklendi.`;
    if (duplicates.length > 0) msg += ` ${duplicates.length} mevcut kaydın durumu güncellendi.`;
    if (missing.length > 0) {
      msg += ` Dikkat: Önceki listede olup yeni listede bulunmayan ${missing.length} adet aktif kayıt tespit edildi (Sihirbazdaki 'Eksik Kayıtlar' listesinden detaylara bakabilirsiniz).`;
    }
    alert(msg);
    this.clearShipmentWizard();
  }

  clearShipmentWizard(): void {
    this.shipmentCsvPasteText.set('');
    this.shipmentCsvParsedPreview.set([]);
    this.newImportRecords.set([]);
    this.duplicateImportRecords.set([]);
    this.missingFromLatestImport.set([]);
  }
}
