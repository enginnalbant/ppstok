import { Injectable, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { Db } from '../database/db.service';
import { InventoryDbService } from '../database/inventory-db.service';
import { migrateLocalDataToFirestore } from '../database/local-migration.utils';
import { computeEnrichedStocks } from '../domain/stock-enrichment.utils';
import { getCariAbbreviationFromList } from '../domain/order-summary.utils';
import { filterActiveInventoryScope } from '../domain/inventory-scope.utils';
import {
  Bookmark,
  CalendarEvent,
  Cari,
  CariFasonFiyat,
  CariMovement,
  JobShipment,
  MutabakatRecord,
  NoteNotebook,
  PlannedOrder,
  PlanningNote,
  PlanningReminder,
  PlanningTodo,
  Requisition,
  RequisitionList,
  Siparis,
  StokHareketi,
  StokKarti,
  StokSayimRapor,
  SubcontractingWork
} from '../../models';

export interface ResponseTemplate {
  id: string;
  title: string;
  category: string;
  translations: { id: string; language: string; content: string }[];
}

@Injectable({ providedIn: 'root' })
export class AppStoreService {
  readonly db = inject(Db);
  readonly invDb = inject(InventoryDbService);
  readonly collectionErrors = this.db.collectionErrors.asReadonly();
  readonly activeInventoryScopeId = this.invDb.activeInventoryScopeId;
  private subscriptions: Subscription[] = [];
  private initialized = false;

  readonly cariler = signal<Cari[]>([]);
  readonly siparisler = signal<Siparis[]>([]);
  /** Raw Firestore `stoklar` & `stokHareketleri` (read-only audit reference; untouched by cutover). */
  readonly allFirestoreStokKartlari = signal<StokKarti[]>([]);
  readonly allFirestoreStokHareketleri = signal<StokHareketi[]>([]);
  /** Active operational stock cards & movements strictly isolated to activeInventoryScopeId. */
  readonly stokKartlari = computed<StokKarti[]>(() =>
    filterActiveInventoryScope(this.allFirestoreStokKartlari(), this.activeInventoryScopeId())
  );
  readonly stokHareketleri = computed<StokHareketi[]>(() =>
    filterActiveInventoryScope(this.allFirestoreStokHareketleri(), this.activeInventoryScopeId())
  );
  readonly plannedOrders = signal<PlannedOrder[]>([]);
  readonly requisitions = signal<Requisition[]>([]);
  readonly requisitionLists = signal<RequisitionList[]>([]);
  readonly cariMovements = signal<CariMovement[]>([]);
  readonly mutabakatRecords = signal<MutabakatRecord[]>([]);
  readonly subcontractingWorks = signal<SubcontractingWork[]>([]);
  readonly cariFasonFiyatlar = signal<CariFasonFiyat[]>([]);
  readonly stokSayimRaporlar = signal<StokSayimRapor[]>([]);
  readonly jobShipments = signal<JobShipment[]>([]);
  readonly responseTemplates = signal<ResponseTemplate[]>([]);
  readonly notebooks = signal<NoteNotebook[]>([]);
  readonly notes = signal<PlanningNote[]>([]);
  readonly todos = signal<PlanningTodo[]>([]);
  readonly events = signal<CalendarEvent[]>([]);
  readonly reminders = signal<PlanningReminder[]>([]);
  readonly bookmarks = signal<Bookmark[]>([]);

  readonly stoklar = computed(() => computeEnrichedStocks(this.stokKartlari(), this.siparisler()));
  readonly kritikStoklarList = computed(() => this.stoklar().filter(s => s.isCritical));

  initSubscriptions(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.invDb.init();
    void migrateLocalDataToFirestore(this.db);
    this.subscriptions.push(
      this.db.getCariler().subscribe(data => this.cariler.set(data)),
      this.db.getSiparisler().subscribe(data => this.siparisler.set(data)),
      this.db.getStoklar().subscribe(data => this.allFirestoreStokKartlari.set(data)),
      this.db.getPlannedOrders().subscribe(data => this.plannedOrders.set(data)),
      this.db.getTalepler().subscribe(data => this.requisitions.set(data)),
      this.db.getCariHareketleri().subscribe(data => this.cariMovements.set(data)),
      this.db.getFasonIsler().subscribe(data => this.subcontractingWorks.set(data)),
      this.db.getCariFasonFiyatlar().subscribe(data => this.cariFasonFiyatlar.set(data)),
      this.db.getMutabakatlar().subscribe(data => this.mutabakatRecords.set(data)),
      this.db.getStokHareketleri().subscribe(data => this.allFirestoreStokHareketleri.set(data)),
      this.db.getStokSayimRaporlar().subscribe(data => this.stokSayimRaporlar.set(data)),
      this.db.getJobShipments().subscribe(data => this.jobShipments.set(data)),
      this.db.getSablonlar().subscribe(data => this.responseTemplates.set(data)),
      this.db.getNotebooks().subscribe(data => this.notebooks.set(data)),
      this.db.getNotes().subscribe(data => this.notes.set(data)),
      this.db.getTodos().subscribe(data => this.todos.set(data)),
      this.db.getEvents().subscribe(data => this.events.set(data)),
      this.db.getReminders().subscribe(data => this.reminders.set(data)),
      this.db.getBookmarks().subscribe(data => this.bookmarks.set(data))
    );
  }

  destroySubscriptions(): void {
    this.subscriptions.forEach(s => s.unsubscribe());
    this.subscriptions = [];
    this.invDb.destroy();
    this.initialized = false;
  }

  getCariName(id: string): string {
    const found = this.cariler().find(c => c.id === id);
    return found ? found.name : 'Belirtilmemiş Cari';
  }

  getCariAbbreviation(cariId: string): string {
    return getCariAbbreviationFromList(this.cariler(), cariId);
  }

  getProductUnit(productCode?: string, productName?: string): string {
    if (productCode) {
      const card = this.stokKartlari().find(s => s.productCode === productCode);
      if (card) return card.unit;
    }
    if (productName) {
      const card = this.stokKartlari().find(s => s.productName.toLowerCase() === productName.toLowerCase());
      if (card) return card.unit;
    }
    return 'Adet';
  }

  getStockBalance(productCode: string): number {
    const card = this.stokKartlari().find(s => s.productCode === productCode);
    return card ? card.initialQty || 0 : 0;
  }
}
