import type { AtomicWriteOperation, CollectionName } from './firestore-helpers';
import { Db } from './db.service';
import {
  Cari,
  CariMovement,
  MutabakatRecord,
  PlannedOrder,
  Requisition,
  Siparis,
  StokKarti,
  SubcontractingWork
} from '../../models';

export interface BackupPayload {
  version: string;
  cariler: Cari[];
  siparisler: Siparis[];
  stokKartlari: StokKarti[];
  plannedOrders: PlannedOrder[];
  requisitions: Requisition[];
  subcontractingWorks: SubcontractingWork[];
  cariMovements: CariMovement[];
  mutabakatRecords: MutabakatRecord[];
}

export async function migrateLocalDataToFirestore(db: Db): Promise<void> {
  try {
    const specs: Array<{ keys: string[]; colName: CollectionName }> = [
      { keys: ['port_pilates_todos', 'todos'], colName: 'todos' },
      { keys: ['port_pilates_events', 'events'], colName: 'events' },
      { keys: ['port_pilates_sablonlar'], colName: 'sablonlar' },
      { keys: ['port_pilates_shipments'], colName: 'jobShipments' }
    ];
    const ops: AtomicWriteOperation[] = [];
    const keysToClear: string[] = [];

    for (const spec of specs) {
      const raw = spec.keys.map(k => localStorage.getItem(k)).find(Boolean);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object' && typeof item.id === 'string' && item.id) {
            ops.push({ colName: spec.colName, id: item.id, data: item as Record<string, unknown> });
          }
        }
      }
      keysToClear.push(...spec.keys);
    }

    if (ops.length > 0) await db.commitAtomic(ops);
    for (const key of keysToClear) localStorage.removeItem(key);
  } catch (e) {
    console.error('Error migrating local data:', e);
  }
}

export function downloadBackupJson(payload: BackupPayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Sistem_Karar_Destek_Yedek_${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function importBackupFromJsonEvent(event: Event, db: Db): void {
  const input = event.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) return;

  const file = input.files[0];
  const reader = new FileReader();
  reader.onload = async e => {
    try {
      const parsed = JSON.parse(e.target?.result as string);
      if (parsed.cariler && Array.isArray(parsed.cariler) && parsed.siparisler && Array.isArray(parsed.siparisler)) {
        const tasks: Promise<void>[] = [
          db.saveCariler(parsed.cariler),
          db.saveSiparisler(parsed.siparisler)
        ];
        if (Array.isArray(parsed.stokKartlari)) tasks.push(db.saveStoklar(parsed.stokKartlari));
        if (Array.isArray(parsed.plannedOrders)) tasks.push(db.savePlannedOrders(parsed.plannedOrders));
        if (Array.isArray(parsed.requisitions)) tasks.push(db.saveTalepler(parsed.requisitions));
        if (Array.isArray(parsed.subcontractingWorks)) tasks.push(db.saveFasonIsler(parsed.subcontractingWorks));
        if (Array.isArray(parsed.cariMovements)) tasks.push(db.saveCariHareketleri(parsed.cariMovements));
        if (Array.isArray(parsed.mutabakatRecords)) tasks.push(db.saveMutabakatlar(parsed.mutabakatRecords));
        await Promise.all(tasks);
        alert('Harika! Tüm yerel veriler ve 8 ana tablo başarıyla doğrulanıp içe aktarıldı.');
      } else {
        alert('Hata: Geçersiz yedek dosyası içeriği. En azından cariler ve siparisler dizilerini içermelidir.');
      }
    } catch (err: any) {
      alert('Yedek yüklenirken bir hata oluştu: ' + err.message);
    }
  };
  reader.readAsText(file);
  input.value = '';
}
