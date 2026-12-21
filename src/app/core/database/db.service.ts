import { Injectable, signal } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import type {
  Bookmark, CalendarEvent, Cari, CariFasonFiyat, CariMovement, JobShipment, MutabakatRecord,
  NoteNotebook, PlannedOrder, PlanningNote, PlanningReminder, PlanningTodo, Requisition,
  Sablon, Siparis, StokHareketi, StokKarti, StokSayimRapor, SubcontractingWork
} from '../../models';
import {
  ALL_COLLECTIONS, type AtomicWriteOperation, type CollectionName, batchDeleteChunks,
  batchWriteChunks, clearFirestoreCollection, commitAtomicOperations, deleteDocument, saveDocument
} from './firestore-helpers';
import { fetchOwnerCollectionPage, mergeUniqueById, subscribeOwnerCollection } from './firestore-pagination.utils';
import { COLLECTION_QUERY_SPECS, CORE_COLLECTIONS, type CollectionGroupId, GROUP_COLLECTIONS } from './firestore-query-specs.utils';
import { LOCAL_SESSION_UID, subscribeLocalCollection } from './local-fallback-store.utils';

@Injectable({ providedIn: 'root' })
export class Db {
  readonly collectionErrors = signal<Record<string, string>>({});
  readonly hasMore = signal<Partial<Record<CollectionName, boolean>>>({});
  readonly loadingMore = signal<Partial<Record<CollectionName, boolean>>>({});

  private readonly subjects = {
    cariler: new BehaviorSubject<Cari[]>([]), siparisler: new BehaviorSubject<Siparis[]>([]),
    stoklar: new BehaviorSubject<StokKarti[]>([]), plannedOrders: new BehaviorSubject<PlannedOrder[]>([]),
    talepler: new BehaviorSubject<Requisition[]>([]), cariHareketleri: new BehaviorSubject<CariMovement[]>([]),
    fasonIsler: new BehaviorSubject<SubcontractingWork[]>([]), mutabakatlar: new BehaviorSubject<MutabakatRecord[]>([]),
    stokHareketleri: new BehaviorSubject<StokHareketi[]>([]), stokSayimRaporlar: new BehaviorSubject<StokSayimRapor[]>([]),
    cariFasonFiyatlar: new BehaviorSubject<CariFasonFiyat[]>([]), jobShipments: new BehaviorSubject<JobShipment[]>([]),
    sablonlar: new BehaviorSubject<Sablon[]>([]), notebooks: new BehaviorSubject<NoteNotebook[]>([]),
    notes: new BehaviorSubject<PlanningNote[]>([]), todos: new BehaviorSubject<PlanningTodo[]>([]),
    events: new BehaviorSubject<CalendarEvent[]>([]), reminders: new BehaviorSubject<PlanningReminder[]>([]),
    bookmarks: new BehaviorSubject<Bookmark[]>([])
  };

  private activeUid: string | null = null;
  private readonly unsubscribers = new Map<CollectionName, () => void>();
  private readonly cursors = new Map<CollectionName, QueryDocumentSnapshot | null>();
  private readonly extraPages = new Map<CollectionName, { id: string }[]>();

  public initData(uid: string): void {
    if (!uid || (this.activeUid === uid && this.unsubscribers.size > 0)) return;
    this.destroyListeners();
    this.activeUid = uid;
    this.ensureCollectionsLoaded(CORE_COLLECTIONS);
  }

  public ensureGroupLoaded(group: CollectionGroupId): void { this.ensureCollectionsLoaded(GROUP_COLLECTIONS[group]); }
  public ensureAllLoaded(): void { this.ensureCollectionsLoaded(ALL_COLLECTIONS); }

  public ensureCollectionsLoaded(cols: readonly CollectionName[]): void {
    const uid = this.activeUid;
    if (!uid) return;
    for (const col of cols) {
      if (this.unsubscribers.has(col)) continue;
      const subject = this.subjects[col] as BehaviorSubject<{ id: string }[]>;
      if (uid === LOCAL_SESSION_UID) {
        this.unsubscribers.set(col, subscribeLocalCollection<{ id: string }>(col, items => subject.next(items)));
        continue;
      }
      const liveProxy = new BehaviorSubject<{ id: string }[]>([]);
      const liveSub = liveProxy.subscribe(firstPage => {
        const extra = this.extraPages.get(col) ?? [];
        subject.next(extra.length > 0 ? mergeUniqueById(firstPage, extra) : firstPage);
      });
      const unsub = subscribeOwnerCollection(
        col, uid, COLLECTION_QUERY_SPECS[col], liveProxy,
        meta => {
          if (!this.extraPages.has(col)) {
            this.cursors.set(col, meta.lastDoc);
            this.hasMore.update(prev => ({ ...prev, [col]: meta.hasMore }));
          }
        },
        err => this.setCollectionError(col, err)
      );
      this.unsubscribers.set(col, () => { unsub(); liveSub.unsubscribe(); });
    }
  }

  public async loadMore(col: CollectionName): Promise<number> {
    if (!this.activeUid || this.loadingMore()[col] || !this.hasMore()[col]) return 0;
    const cursor = this.cursors.get(col) ?? null;
    if (!cursor) return 0;
    this.loadingMore.update(prev => ({ ...prev, [col]: true }));
    try {
      const page = await fetchOwnerCollectionPage<{ id: string }>(col, COLLECTION_QUERY_SPECS[col], cursor);
      this.extraPages.set(col, mergeUniqueById(this.extraPages.get(col) ?? [], page.items));
      this.cursors.set(col, page.lastDoc);
      this.hasMore.update(prev => ({ ...prev, [col]: page.hasMore }));
      const subject = this.subjects[col] as BehaviorSubject<{ id: string }[]>;
      subject.next(mergeUniqueById(subject.value, page.items));
      return page.items.length;
    } finally {
      this.loadingMore.update(prev => ({ ...prev, [col]: false }));
    }
  }

  public destroyListeners(): void {
    this.unsubscribers.forEach(unsub => unsub());
    this.unsubscribers.clear();
    this.cursors.clear();
    this.extraPages.clear();
    this.activeUid = null;
    this.hasMore.set({});
    this.loadingMore.set({});
    this.collectionErrors.set({});
    for (const col of ALL_COLLECTIONS) (this.subjects[col] as BehaviorSubject<unknown[]>).next([]);
  }

  private setCollectionError(col: CollectionName, err: Error | null): void {
    this.collectionErrors.update(prev => {
      if (!err) {
        if (!(col in prev)) return prev;
        const { [col]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [col]: err.message || 'Veri yüklenemedi' };
    });
  }

  public clearCollection(colName: string): Promise<void> { return clearFirestoreCollection(colName); }
  public async clearAllData(): Promise<void> { for (const col of ALL_COLLECTIONS) await clearFirestoreCollection(col); }
  public commitAtomic(ops: AtomicWriteOperation[]): Promise<void> { return commitAtomicOperations(ops); }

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

  // BULK WRITES & DELETES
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

  deleteCari(id: string) { return deleteDocument('cariler', id); }
  deleteSiparis(id: string) { return deleteDocument('siparisler', id); }
  deleteSiparisler(ids: string[]) { return batchDeleteChunks('siparisler', ids); }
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
