import { Injectable, signal } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import type {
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
  Sablon,
  Siparis,
  StokHareketi,
  StokKarti,
  StokSayimRapor,
  SubcontractingWork
} from '../../models';
import {
  ALL_COLLECTIONS,
  batchDeleteChunks,
  batchWriteChunks,
  clearFirestoreCollection,
  deleteDocument,
  saveDocument,
  subscribeFirestoreCollection
} from './firestore-helpers';

@Injectable({ providedIn: 'root' })
export class Db {
  readonly collectionErrors = signal<Record<string, string>>({});

  private readonly subjects = {
    cariler: new BehaviorSubject<Cari[]>([]),
    siparisler: new BehaviorSubject<Siparis[]>([]),
    stoklar: new BehaviorSubject<StokKarti[]>([]),
    plannedOrders: new BehaviorSubject<PlannedOrder[]>([]),
    talepler: new BehaviorSubject<Requisition[]>([]),
    cariHareketleri: new BehaviorSubject<CariMovement[]>([]),
    fasonIsler: new BehaviorSubject<SubcontractingWork[]>([]),
    mutabakatlar: new BehaviorSubject<MutabakatRecord[]>([]),
    stokHareketleri: new BehaviorSubject<StokHareketi[]>([]),
    stokSayimRaporlar: new BehaviorSubject<StokSayimRapor[]>([]),
    cariFasonFiyatlar: new BehaviorSubject<CariFasonFiyat[]>([]),
    jobShipments: new BehaviorSubject<JobShipment[]>([]),
    sablonlar: new BehaviorSubject<Sablon[]>([]),
    notebooks: new BehaviorSubject<NoteNotebook[]>([]),
    notes: new BehaviorSubject<PlanningNote[]>([]),
    todos: new BehaviorSubject<PlanningTodo[]>([]),
    events: new BehaviorSubject<CalendarEvent[]>([]),
    reminders: new BehaviorSubject<PlanningReminder[]>([]),
    bookmarks: new BehaviorSubject<Bookmark[]>([])
  };

  private unsubscribers: (() => void)[] = [];
  private listenersInitialized = false;

  constructor() {
    this.initData();
  }

  public initData(): void {
    if (this.listenersInitialized) return;
    this.listenersInitialized = true;
    for (const col of ALL_COLLECTIONS) {
      const subject = this.subjects[col] as BehaviorSubject<unknown[]>;
      this.unsubscribers.push(
        subscribeFirestoreCollection(col, subject, undefined, err => {
          this.collectionErrors.update(prev => {
            if (!err) {
              if (!(col in prev)) return prev;
              const next = { ...prev };
              delete next[col];
              return next;
            }
            return { ...prev, [col]: err.message || 'Veri yüklenemedi' };
          });
        })
      );
    }
  }

  public destroyListeners(): void {
    this.unsubscribers.forEach(unsub => unsub());
    this.unsubscribers = [];
    this.listenersInitialized = false;
  }

  public clearCollection(colName: string): Promise<void> {
    return clearFirestoreCollection(colName);
  }

  public async clearAllData(): Promise<void> {
    for (const col of ALL_COLLECTIONS) {
      await clearFirestoreCollection(col);
    }
  }

  // READ OBSERVABLES
  getCariler(): Observable<Cari[]> { return this.subjects.cariler.asObservable(); }
  getSiparisler(): Observable<Siparis[]> { return this.subjects.siparisler.asObservable(); }
  getStoklar(): Observable<StokKarti[]> { return this.subjects.stoklar.asObservable(); }
  getPlannedOrders(): Observable<PlannedOrder[]> { return this.subjects.plannedOrders.asObservable(); }
  getTalepler(): Observable<Requisition[]> { return this.subjects.talepler.asObservable(); }
  getCariHareketleri(): Observable<CariMovement[]> { return this.subjects.cariHareketleri.asObservable(); }
  getFasonIsler(): Observable<SubcontractingWork[]> { return this.subjects.fasonIsler.asObservable(); }
  getMutabakatlar(): Observable<MutabakatRecord[]> { return this.subjects.mutabakatlar.asObservable(); }
  getStokHareketleri(): Observable<StokHareketi[]> { return this.subjects.stokHareketleri.asObservable(); }
  getStokSayimRaporlar(): Observable<StokSayimRapor[]> { return this.subjects.stokSayimRaporlar.asObservable(); }
  getCariFasonFiyatlar(): Observable<CariFasonFiyat[]> { return this.subjects.cariFasonFiyatlar.asObservable(); }
  getJobShipments(): Observable<JobShipment[]> { return this.subjects.jobShipments.asObservable(); }
  getSablonlar(): Observable<Sablon[]> { return this.subjects.sablonlar.asObservable(); }
  getNotebooks(): Observable<NoteNotebook[]> { return this.subjects.notebooks.asObservable(); }
  getNotes(): Observable<PlanningNote[]> { return this.subjects.notes.asObservable(); }
  getTodos(): Observable<PlanningTodo[]> { return this.subjects.todos.asObservable(); }
  getEvents(): Observable<CalendarEvent[]> { return this.subjects.events.asObservable(); }
  getReminders(): Observable<PlanningReminder[]> { return this.subjects.reminders.asObservable(); }
  getBookmarks(): Observable<Bookmark[]> { return this.subjects.bookmarks.asObservable(); }

  // SINGLE DOCUMENT WRITES
  saveCari(cari: Cari) { return saveDocument('cariler', cari); }
  saveSiparis(siparis: Siparis) { return saveDocument('siparisler', siparis); }
  saveStok(stok: StokKarti) { return saveDocument('stoklar', stok); }
  savePlannedOrder(order: PlannedOrder) { return saveDocument('plannedOrders', order); }
  saveTalep(talep: Requisition) { return saveDocument('talepler', talep); }
  saveCariHareketi(move: CariMovement) { return saveDocument('cariHareketleri', move); }
  saveFasonIs(work: SubcontractingWork) { return saveDocument('fasonIsler', work); }
  saveMutabakat(record: MutabakatRecord) { return saveDocument('mutabakatlar', record); }
  saveStokHareketi(move: StokHareketi) { return saveDocument('stokHareketleri', move); }
  saveStokSayimRapor(rapor: StokSayimRapor) { return saveDocument('stokSayimRaporlar', rapor); }
  saveCariFasonFiyat(fiyat: CariFasonFiyat) { return saveDocument('cariFasonFiyatlar', fiyat); }
  saveJobShipment(shipment: JobShipment) { return saveDocument('jobShipments', shipment); }
  saveSablon(sablon: Sablon) { return saveDocument('sablonlar', sablon); }
  saveNotebook(notebook: NoteNotebook) { return saveDocument('notebooks', notebook); }
  saveNote(note: PlanningNote) { return saveDocument('notes', note); }
  saveTodo(todo: PlanningTodo) { return saveDocument('todos', todo); }
  saveEvent(event: CalendarEvent) { return saveDocument('events', event); }
  saveReminder(reminder: PlanningReminder) { return saveDocument('reminders', reminder); }
  saveBookmark(bookmark: Bookmark) { return saveDocument('bookmarks', bookmark); }

  // BULK WRITES
  saveCariler(items: Cari[]) { return batchWriteChunks('cariler', items); }
  saveSiparisler(items: Siparis[]) { return batchWriteChunks('siparisler', items); }
  saveStoklar(items: StokKarti[]) { return batchWriteChunks('stoklar', items); }
  savePlannedOrders(items: PlannedOrder[]) { return batchWriteChunks('plannedOrders', items); }
  saveTalepler(items: Requisition[]) { return batchWriteChunks('talepler', items); }
  saveFasonIsler(items: SubcontractingWork[]) { return batchWriteChunks('fasonIsler', items); }
  saveCariHareketleri(items: CariMovement[]) { return batchWriteChunks('cariHareketleri', items); }
  saveMutabakatlar(items: MutabakatRecord[]) { return batchWriteChunks('mutabakatlar', items); }
  saveStokHareketleri(items: StokHareketi[]) { return batchWriteChunks('stokHareketleri', items); }
  saveCariFasonFiyatlar(items: CariFasonFiyat[]) { return batchWriteChunks('cariFasonFiyatlar', items); }
  saveJobShipments(items: JobShipment[]) { return batchWriteChunks('jobShipments', items); }

  // DELETES
  deleteCari(id: string) { return deleteDocument('cariler', id); }
  deleteSiparis(id: string) { return deleteDocument('siparisler', id); }
  deleteStok(id: string) { return deleteDocument('stoklar', id); }
  deleteStoklar(ids: string[]) { return batchDeleteChunks('stoklar', ids); }
  deletePlannedOrder(id: string) { return deleteDocument('plannedOrders', id); }
  deleteTalep(id: string) { return deleteDocument('talepler', id); }
  deleteTalepler(ids: string[]) { return batchDeleteChunks('talepler', ids); }
  deleteCariHareketi(id: string) { return deleteDocument('cariHareketleri', id); }
  deleteFasonIs(id: string) { return deleteDocument('fasonIsler', id); }
  deleteMutabakat(id: string) { return deleteDocument('mutabakatlar', id); }
  deleteStokHareketi(id: string) { return deleteDocument('stokHareketleri', id); }
  deleteCariFasonFiyat(id: string) { return deleteDocument('cariFasonFiyatlar', id); }
  deleteJobShipment(id: string) { return deleteDocument('jobShipments', id); }
  deleteSablon(id: string) { return deleteDocument('sablonlar', id); }
  deleteNotebook(id: string) { return deleteDocument('notebooks', id); }
  deleteNote(id: string) { return deleteDocument('notes', id); }
  deleteTodo(id: string) { return deleteDocument('todos', id); }
  deleteEvent(id: string) { return deleteDocument('events', id); }
  deleteReminder(id: string) { return deleteDocument('reminders', id); }
  deleteBookmark(id: string) { return deleteDocument('bookmarks', id); }
}
