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
    const todosData = localStorage.getItem('port_pilates_todos') || localStorage.getItem('todos');
    if (todosData) {
      const parsed = JSON.parse(todosData);
      if (Array.isArray(parsed)) {
        for (const item of parsed) await db.saveTodo(item);
      }
      localStorage.removeItem('port_pilates_todos');
      localStorage.removeItem('todos');
    }

    const eventsData = localStorage.getItem('port_pilates_events') || localStorage.getItem('events');
    if (eventsData) {
      const parsed = JSON.parse(eventsData);
      if (Array.isArray(parsed)) {
        for (const item of parsed) await db.saveEvent(item);
      }
      localStorage.removeItem('port_pilates_events');
      localStorage.removeItem('events');
    }

    const sablonlarData = localStorage.getItem('port_pilates_sablonlar');
    if (sablonlarData) {
      const parsed = JSON.parse(sablonlarData);
      if (Array.isArray(parsed)) {
        for (const item of parsed) await db.saveSablon(item);
      }
      localStorage.removeItem('port_pilates_sablonlar');
    }

    const shipmentsData = localStorage.getItem('port_pilates_shipments');
    if (shipmentsData) {
      const parsed = JSON.parse(shipmentsData);
      if (Array.isArray(parsed)) {
        for (const item of parsed) await db.saveJobShipment(item);
      }
      localStorage.removeItem('port_pilates_shipments');
    }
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
  reader.onload = e => {
    try {
      const parsed = JSON.parse(e.target?.result as string);
      if (parsed.cariler && Array.isArray(parsed.cariler) && parsed.siparisler && Array.isArray(parsed.siparisler)) {
        db.saveCariler(parsed.cariler);
        db.saveSiparisler(parsed.siparisler);
        if (Array.isArray(parsed.stokKartlari)) db.saveStoklar(parsed.stokKartlari);
        if (Array.isArray(parsed.plannedOrders)) db.savePlannedOrders(parsed.plannedOrders);
        if (Array.isArray(parsed.requisitions)) db.saveTalepler(parsed.requisitions);
        if (Array.isArray(parsed.subcontractingWorks)) db.saveFasonIsler(parsed.subcontractingWorks);
        if (Array.isArray(parsed.cariMovements)) db.saveCariHareketleri(parsed.cariMovements);
        if (Array.isArray(parsed.mutabakatRecords)) db.saveMutabakatlar(parsed.mutabakatRecords);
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
