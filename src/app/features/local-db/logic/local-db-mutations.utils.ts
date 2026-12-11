import { Db } from '../../../core/database/db.service';
import {
  buildIndustrySeedDataset,
  getIndustrySeedSuccessMessage,
  IndustrySeedType
} from '../../../core/seed/industry-seed.utils';
import { Cari, StokKarti } from '../../../models';
import { DbTablesSnapshot, LocalDbTableName } from './local-db-explorer.utils';

export function buildMissingCariPlaceholders(snapshot: DbTablesSnapshot): Cari[] {
  const existingIds = new Set(snapshot.cariler.map(c => c.id));
  const missingIds = new Set<string>();
  snapshot.siparisler.forEach(s => { if (!existingIds.has(s.cariId)) missingIds.add(s.cariId); });
  snapshot.cariMovements.forEach(m => { if (!existingIds.has(m.cariId)) missingIds.add(m.cariId); });
  return Array.from(missingIds).map(id => ({
    id,
    name: `Otomatik Tanımlanan Cari [ID: ${id.substring(0, 6).toUpperCase()}]`,
    phone: '+90 000 000 0000',
    address: 'Veritabanı Entegrite Sihirbazı Ataması',
    taxNo: '1111111111'
  }));
}

export function buildMissingProductPlaceholders(snapshot: DbTablesSnapshot): StokKarti[] {
  const existingCodes = new Set(snapshot.stokKartlari.map(s => s.productCode));
  const missingCodes = new Set<string>();
  snapshot.subcontractingWorks.forEach(f => { if (!existingCodes.has(f.productCode)) missingCodes.add(f.productCode); });
  snapshot.requisitions.forEach(r => { if (r.productCode && !existingCodes.has(r.productCode)) missingCodes.add(r.productCode); });
  return Array.from(missingCodes).map(code => ({
    id: 'st-auto-' + Math.random().toString(36).substring(2, 9),
    productCode: code,
    productName: `Sistem Otomatik Malzemesi [${code}]`,
    unit: 'Adet',
    safetyStock: 10,
    initialQty: 100,
    notes: 'Veritabanı Sihirbazı Ataması'
  }));
}

export async function saveTableRowToDb(db: Db, table: LocalDbTableName, row: any): Promise<void> {
  switch (table) {
    case 'cariler': await db.saveCari(row); break;
    case 'siparisler': await db.saveSiparis(row); break;
    case 'stokKartlari': await db.saveStok(row); break;
    case 'subcontractingWorks': await db.saveFasonIs(row); break;
    case 'plannedOrders': await db.savePlannedOrder(row); break;
    case 'requisitions': await db.saveTalep(row); break;
    case 'cariMovements': await db.saveCariHareketi(row); break;
    case 'mutabakatRecords': await db.saveMutabakat(row); break;
  }
}

export async function deleteTableRowFromDb(db: Db, table: LocalDbTableName, id: string): Promise<void> {
  switch (table) {
    case 'cariler': await db.deleteCari(id); break;
    case 'siparisler': await db.deleteSiparis(id); break;
    case 'stokKartlari': await db.deleteStok(id); break;
    case 'subcontractingWorks': await db.deleteFasonIs(id); break;
    case 'plannedOrders': await db.deletePlannedOrder(id); break;
    case 'requisitions': await db.deleteTalep(id); break;
    case 'cariMovements': await db.deleteCariHareketi(id); break;
    case 'mutabakatRecords': await db.deleteMutabakat(id); break;
  }
}

export async function executeAuditFixAction(db: Db, snapshot: DbTablesSnapshot, action: string): Promise<string | null> {
  if (action === 'fix_negative_stocks') {
    const negativeStocks = snapshot.stokKartlari.filter(st => st.initialQty < 0).map(st => ({ ...st, initialQty: 0 }));
    if (negativeStocks.length === 0) return 'Düzeltilecek negatif stok bulunamadı.';
    await db.saveStoklar(negativeStocks);
    return `${negativeStocks.length} adet negatif stok seviyesi 0 olarak güncellendi.`;
  }
  if (action === 'fix_cari_refs') {
    const newCaris = buildMissingCariPlaceholders(snapshot);
    if (newCaris.length === 0) return 'Düzeltilecek kayıp referans bulunamadı.';
    await db.saveCariler(newCaris);
    return `${newCaris.length} adet kayıp tedarikçi referansı çözüldü.`;
  }
  if (action === 'fix_product_code_refs') {
    const newStocks = buildMissingProductPlaceholders(snapshot);
    if (newStocks.length === 0) return 'Düzeltilecek kayıp ürün kodu bulunamadı.';
    await db.saveStoklar(newStocks);
    return `${newStocks.length} adet kayıp ürün kodu için stok kartı oluşturuldu.`;
  }
  return null;
}

export async function seedIndustryDatasetToDb(db: Db, type: IndustrySeedType, append: boolean): Promise<string> {
  if (!append) await db.clearAllData();
  const seed = buildIndustrySeedDataset(type);
  await Promise.all([
    db.saveCariler(seed.cariler),
    db.saveStoklar(seed.stoklar),
    db.saveSiparisler(seed.siparisler),
    db.saveTalepler(seed.talepler),
    db.saveCariHareketleri(seed.cariHareketleri),
    db.saveFasonIsler(seed.fasonIsler),
    db.savePlannedOrders(seed.plannedOrders),
    db.saveMutabakatlar(seed.mutabakatlar)
  ]);
  return getIndustrySeedSuccessMessage(type, append);
}
