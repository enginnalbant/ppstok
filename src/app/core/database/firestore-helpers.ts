import {
  collection, deleteDoc, doc, documentId, getDocFromServer, getDocs, limit, orderBy,
  query, setDoc, startAfter, where, writeBatch, type QueryConstraint, type QueryDocumentSnapshot
} from 'firebase/firestore';
import { firebaseAuth, firestore } from './firebase.config';
import {
  clearLocalCollection, commitLocalAtomicOperations, deleteLocalDocuments, upsertLocalDocuments
} from './local-fallback-store.utils';

export const ALL_COLLECTIONS = [
  'cariler', 'siparisler', 'stoklar', 'plannedOrders', 'talepler', 'cariHareketleri',
  'fasonIsler', 'mutabakatlar', 'stokHareketleri', 'notebooks', 'notes', 'todos',
  'events', 'reminders', 'bookmarks', 'jobShipments', 'sablonlar', 'stokSayimRaporlar', 'cariFasonFiyatlar'
] as const;

export const INVENTORY_ENGINE_COLLECTIONS = [
  'partCategories', 'warehouses', 'stockLocations', 'stockItems', 'supplierParts',
  'purchaseQuotations', 'inventoryLedger', 'inventoryEvents', 'inventorySettings', 'stockReceipts', 'inventoryCounters'
] as const;

export type CollectionName = (typeof ALL_COLLECTIONS)[number];
export type InventoryCollectionName = (typeof INVENTORY_ENGINE_COLLECTIONS)[number];
export type OutboxCollectionName = 'integrationOutbox';
export type AnyCollectionName = CollectionName | InventoryCollectionName | OutboxCollectionName;

export enum FirestoreOperationType {
  CREATE = 'create', UPDATE = 'update', DELETE = 'delete',
  LIST = 'list', GET = 'get', WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: FirestoreOperationType;
  path: string | null;
  authInfo: {
    userId?: string | null; email?: string | null; emailVerified?: boolean | null;
    isAnonymous?: boolean | null; tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function getCurrentAuthUid(): string | null {
  const user = firebaseAuth.currentUser;
  return !user || user.isAnonymous ? null : user.uid;
}

export function requireAuthUid(operationType: FirestoreOperationType, path: string): string {
  const uid = getCurrentAuthUid();
  if (!uid) handleFirestoreError(new Error('Oturum açmadan veritabanı işlemi yapılamaz.'), operationType, path);
  return uid;
}

export function handleFirestoreError(error: unknown, operationType: FirestoreOperationType, path: string | null): never {
  const user = firebaseAuth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: user?.uid ?? null, email: user?.email ?? null, emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null, tenantId: user?.tenantId ?? null,
      providerInfo: user?.providerData?.map(p => ({ providerId: p.providerId, email: p.email })) ?? []
    }
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(firestore, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export function cleanUndefined<T>(obj: T): T {
  if (obj === null || obj === undefined) return null as unknown as T;
  if (Array.isArray(obj)) return obj.map(item => cleanUndefined(item)) as unknown as T;
  if (typeof obj === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const key of Object.keys(obj as Record<string, unknown>)) {
      const val = (obj as Record<string, unknown>)[key];
      if (val !== undefined) cleaned[key] = cleanUndefined(val);
    }
    return cleaned as T;
  }
  return obj;
}

export function stampOwner<T extends Record<string, unknown>>(data: T, uid: string): T & { ownerId: string } {
  return cleanUndefined({ ...data, ownerId: uid }) as T & { ownerId: string };
}

export async function saveDocument<T extends { id: string }>(colName: AnyCollectionName, item: T): Promise<void> {
  const uid = getCurrentAuthUid();
  if (!uid) { upsertLocalDocuments(colName, [cleanUndefined(item)]); return; }
  try {
    await setDoc(doc(firestore, colName, item.id), stampOwner(item as unknown as Record<string, unknown>, uid));
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.WRITE, `${colName}/${item.id}`);
  }
}

export async function deleteDocument(colName: AnyCollectionName, id: string): Promise<void> {
  const uid = getCurrentAuthUid();
  if (!uid) { deleteLocalDocuments(colName, [id]); return; }
  try {
    await deleteDoc(doc(firestore, colName, id));
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.DELETE, `${colName}/${id}`);
  }
}

export interface AtomicWriteOperation {
  colName: AnyCollectionName;
  id: string;
  data: Record<string, unknown>;
  mode?: 'set' | 'delete';
}

export async function commitAtomicOperations(ops: AtomicWriteOperation[], chunkSize = 450): Promise<void> {
  if (ops.length === 0) return;
  const uid = getCurrentAuthUid();
  if (!uid) { commitLocalAtomicOperations(ops); return; }
  try {
    for (let i = 0; i < ops.length; i += chunkSize) {
      const batch = writeBatch(firestore);
      for (const op of ops.slice(i, i + chunkSize)) {
        const ref = doc(firestore, op.colName, op.id);
        if (op.mode === 'delete') batch.delete(ref);
        else batch.set(ref, stampOwner(op.data, uid));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.WRITE, `atomicBatch(${ops.length})`);
  }
}

export async function batchWriteChunks<T extends { id: string }>(
  colName: AnyCollectionName, items: T[], chunkSize = 400
): Promise<void> {
  if (items.length === 0) return;
  const uid = getCurrentAuthUid();
  if (!uid) { upsertLocalDocuments(colName, items.map(item => cleanUndefined(item))); return; }
  try {
    for (let i = 0; i < items.length; i += chunkSize) {
      const batch = writeBatch(firestore);
      for (const item of items.slice(i, i + chunkSize)) {
        batch.set(doc(firestore, colName, item.id), stampOwner(item as unknown as Record<string, unknown>, uid));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.WRITE, `${colName}(${items.length})`);
  }
}

export async function batchDeleteChunks(colName: AnyCollectionName, ids: string[], chunkSize = 400): Promise<void> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return;
  const uid = getCurrentAuthUid();
  if (!uid) { deleteLocalDocuments(colName, uniqueIds); return; }
  try {
    for (let i = 0; i < uniqueIds.length; i += chunkSize) {
      const batch = writeBatch(firestore);
      for (const id of uniqueIds.slice(i, i + chunkSize)) batch.delete(doc(firestore, colName, id));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.DELETE, `${colName}(${uniqueIds.length})`);
  }
}

export async function clearFirestoreCollection(colName: string, chunkSize = 400): Promise<void> {
  const uid = getCurrentAuthUid();
  if (!uid) { clearLocalCollection(colName); return; }
  try {
    let cursor: QueryDocumentSnapshot | null = null;
    while (true) {
      const constraints: QueryConstraint[] = [where('ownerId', '==', uid), orderBy(documentId()), limit(chunkSize)];
      if (cursor) constraints.push(startAfter(cursor));
      const snap = await getDocs(query(collection(firestore, colName), ...constraints));
      if (snap.empty) break;
      const batch = writeBatch(firestore);
      for (const d of snap.docs) batch.delete(d.ref);
      await batch.commit();
      if (snap.docs.length < chunkSize) break;
      cursor = snap.docs[snap.docs.length - 1];
    }
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.DELETE, colName);
  }
}
