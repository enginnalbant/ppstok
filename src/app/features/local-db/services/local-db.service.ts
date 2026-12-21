import { Injectable, computed, inject, signal } from '@angular/core';
import { buildDbAuditReports, DbAuditReport } from '../../../core/database/db-audit.utils';
import { downloadBackupJson, importBackupFromJsonEvent } from '../../../core/database/local-migration.utils';
import { IndustrySeedType } from '../../../core/seed/industry-seed.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import {
  buildNewDbRowTemplate,
  computeDbStorageStats,
  DbStorageStats,
  DbTablesSnapshot,
  filterDbTableRows,
  getDbTableRowsFromSnapshot,
  LocalDbSection,
  LocalDbTableName
} from '../logic/local-db-explorer.utils';
import {
  deleteTableRowFromDb,
  executeAuditFixAction,
  saveTableRowToDb,
  seedIndustryDatasetToDb
} from '../logic/local-db-mutations.utils';

@Injectable({ providedIn: 'root' })
export class LocalDbService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);

  readonly isLocalDbModalOpen = signal<boolean>(false);
  readonly localDbActiveSec = signal<LocalDbSection>('stats');
  readonly localDbSelectedTable = signal<LocalDbTableName>('stokKartlari');
  readonly localDbSearchQuery = signal<string>('');
  readonly localDbEditingRecordId = signal<string | null>(null);
  readonly localDbEditingRawJson = signal<string>('');

  private readonly snapshot = computed<DbTablesSnapshot>(() => ({
    cariler: this.store.cariler(),
    siparisler: this.store.siparisler(),
    stokKartlari: this.store.stokKartlari(),
    subcontractingWorks: this.store.subcontractingWorks(),
    plannedOrders: this.store.plannedOrders(),
    requisitions: this.store.requisitions(),
    cariMovements: this.store.cariMovements(),
    mutabakatRecords: this.store.mutabakatRecords(),
    stokHareketleri: this.store.stokHareketleri()
  }));

  readonly dbAuditReportsComputed = computed<DbAuditReport[]>(() => this.getDbAuditReports());
  readonly dbStorageStatsComputed = computed<DbStorageStats>(() => this.getDbStorageStats());

  readonly filteredDbTableRows = computed<any[]>(() => {
    const rows = getDbTableRowsFromSnapshot(this.snapshot(), this.localDbSelectedTable());
    return filterDbTableRows(rows, this.localDbSearchQuery());
  });

  getDbTableRows(tableName: LocalDbTableName): any[] {
    return getDbTableRowsFromSnapshot(this.snapshot(), tableName);
  }

  getDbAuditReports(): DbAuditReport[] {
    const s = this.snapshot();
    return buildDbAuditReports({
      cariler: s.cariler,
      siparisler: s.siparisler,
      stokKartlari: s.stokKartlari,
      subcontractingWorks: s.subcontractingWorks,
      cariMovements: s.cariMovements
    });
  }

  getDbStorageStats(): DbStorageStats {
    return computeDbStorageStats(this.snapshot(), this.getDbAuditReports());
  }

  exportToJson(): void {
    this.store.ensureAllCollectionsLoaded();
    const s = this.snapshot();
    downloadBackupJson({
      version: '2.0',
      cariler: s.cariler,
      siparisler: s.siparisler,
      stokKartlari: s.stokKartlari,
      plannedOrders: s.plannedOrders,
      requisitions: s.requisitions,
      subcontractingWorks: s.subcontractingWorks,
      cariMovements: s.cariMovements,
      mutabakatRecords: s.mutabakatRecords
    });
  }

  importFromJson(event: Event): void {
    importBackupFromJsonEvent(event, this.store.db);
  }

  async runDbAuditFix(action: string): Promise<void> {
    if (action === 'create_requisition') {
      this.isLocalDbModalOpen.set(false);
      this.ui.activeTab.set('talep_listesi');
      return;
    }
    const msg = await executeAuditFixAction(this.store.db, this.snapshot(), action);
    if (msg) alert(msg);
  }

  editDbRecord(row: any): void {
    this.localDbEditingRecordId.set(row.id);
    this.localDbEditingRawJson.set(JSON.stringify(row, null, 2));
  }

  addNewDbRowTemplate(): void {
    const templateObj = buildNewDbRowTemplate(this.localDbSelectedTable(), this.ui.todayIsoDate);
    this.localDbEditingRecordId.set('new');
    this.localDbEditingRawJson.set(JSON.stringify(templateObj, null, 2));
  }

  async saveDbRecordEdit(): Promise<void> {
    await this.parseAndSaveRow('Seçili satır verisi başarıyla güncellendi!');
  }

  async saveNewDbRecord(): Promise<void> {
    await this.parseAndSaveRow('Yeni kayıt başarıyla eklendi!');
  }

  private async parseAndSaveRow(successMessage: string): Promise<void> {
    try {
      const row = JSON.parse(this.localDbEditingRawJson());
      if (!row.id) {
        alert('Hata: Kaydın benzersiz bir "id" alanı olmalıdır!');
        return;
      }
      await saveTableRowToDb(this.store.db, this.localDbSelectedTable(), row);
      this.localDbEditingRecordId.set(null);
      alert(successMessage);
    } catch (err: any) {
      alert('JSON formatı geçersiz! Hata detayları:\n' + err.message);
    }
  }

  deleteDbRow(id: string): void {
    const table = this.localDbSelectedTable();
    this.ui.showConfirm(
      'Kaydı Sil',
      'Bu kaydı veritabanından tamamen silmek istediğinize emin misiniz? Bu işlem geri alınamaz.',
      async () => {
        await deleteTableRowFromDb(this.store.db, table, id);
        alert('Kayıt veritabanından başarıyla silindi.');
      }
    );
  }

  seedIndustryDataset(type: IndustrySeedType, append = false): void {
    const title = append ? 'Simülasyon Verisi Ekle' : 'Sıfırdan Simülasyon Verisi Yükle';
    const message = append
      ? `Mevcut verileriniz korunarak ${type.toUpperCase()} sektörü örnek verileri eklenecektir. Onaylıyor musunuz?`
      : `Mevcut tüm verileriniz silinecek ve ${type.toUpperCase()} sektörü örnek verileri yüklenecektir. Onaylıyor musunuz?`;
    this.ui.showConfirm(
      title,
      message,
      async () => {
        const msg = await seedIndustryDatasetToDb(this.store.db, type, append);
        alert(msg);
      },
      append ? 'Evet, Ekle' : 'Evet, Sıfırdan Yükle'
    );
  }

  resetDatabase(): void {
    this.ui.showConfirm(
      'Sistemi Sıfırla (Temizle)',
      'Veritabanındaki tüm cari, stok, sipariş, fason iş ve diğer hareket kayıtlarını tamamen silmek istediğinize emin misiniz? Bu işlem geri alınamaz.',
      async () => {
        await this.store.db.clearAllData();
        alert('Tüm bulut veritabanı başarıyla temizlendi! Yepyeni bir kullanıma hazırsınız.');
      }
    );
  }
}
