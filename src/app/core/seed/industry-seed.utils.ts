import {
  IndustrySeedDataset,
  IndustrySeedType,
  METAL_SEED_DATASET,
  TEXTILE_SEED_DATASET
} from './industry-seed-data.utils';

export type { IndustrySeedDataset, IndustrySeedType };

const HIRDAVAT_AMBALAJ_YAY_SEED_DATASET: IndustrySeedDataset = {
  cariler: [
    { id: 'hr_c_1', name: 'Üçel Hırdavat Ltd. Şti.', phone: '0212 243 4455', address: 'Karaköy, İstanbul', taxNo: '3901112223', authorizedPerson: 'Cemil Üçel' },
    { id: 'hr_c_2', name: 'Öztem Kalıp Civata & Vida', phone: '0216 451 9900', address: 'Dudullu OSB, İstanbul', taxNo: '3902223334', authorizedPerson: 'Temel Öztem' },
    { id: 'hr_c_3', name: 'İnoks Ege Civata Sanayi', phone: '0232 479 2211', address: 'Bornova, İzmir', taxNo: '3903334445', authorizedPerson: 'Ege Bey' },
    { id: 'hr_c_4', name: 'Bizim Ambalaj Karton Ltd.', phone: '0212 671 0033', address: 'İkitelli OSB, İstanbul', taxNo: '3904445556', authorizedPerson: 'Remzi Paketçi' },
    { id: 'hr_c_5', name: 'Ege Yay Çelik Sanayi', phone: '0232 254 7788', address: 'Kısıkköy, İzmir', taxNo: '3905556667', authorizedPerson: 'Kemal Yaycı' }
  ],
  stoklar: [
    { id: 'hr_s_1', productCode: 'PUL-GALV-516', productName: '5/16 Pul Galvaniz Kaplama', unit: 'Kg', safetyStock: 150, initialQty: 300, notes: 'Mekanik mukavemetli galvanizli rondela', barcode: '868003000301', purchasePrice: 45, sellingPrice: 65, category: 'Hırdavat' },
    { id: 'hr_s_2', productCode: 'CIV-M8-ALY', productName: 'M8 Alyen Başlı Civata 8.8 Sınıfı', unit: 'Adet', safetyStock: 1000, initialQty: 850, notes: '8.8 çelik yüksek dayanımlı imalat vidası', barcode: '868003000302', purchasePrice: 2.2, sellingPrice: 3.8, category: 'Bağlantı Elemanı' },
    { id: 'hr_s_3', productCode: 'BND-KOL-SFT', productName: 'Şeffaf Koli Bandı 45x100m', unit: 'Adet', safetyStock: 120, initialQty: 45, notes: 'Akrilik ambalaj bandı ultra yapışkan', barcode: '868003000303', purchasePrice: 12, sellingPrice: 19, category: 'Ambalaj' },
    { id: 'hr_s_4', productCode: 'YAY-C-BAS', productName: 'Çelik Çekme Baskı Yayı 1.2mm', unit: 'Adet', safetyStock: 500, initialQty: 1100, notes: 'Paslanmaz yaylık çelik telden mamul', barcode: '868003000304', purchasePrice: 15, sellingPrice: 24, category: 'Yay Grubu' },
    { id: 'hr_s_5', productCode: 'KUT-60-40-40', productName: 'Çift Oluklu Koli 60x40x40', unit: 'Adet', safetyStock: 250, initialQty: 100, notes: 'BC Dalga dayanıklı sevk kolisi', barcode: '868003000305', purchasePrice: 18, sellingPrice: 28, category: 'Ambalaj' }
  ],
  siparisler: [
    {
      id: 'hr_sip_1',
      cariId: 'hr_c_1',
      date: '2026-06-25',
      orderNo: 'HR-SIP-2026-015',
      vadeDays: 30,
      currency: '₺',
      notes: 'Müteahhit şantiye hırdavat alımı',
      siparisDurumu: 'Sipariş Verildi',
      cancelled: false,
      items: [
        {
          id: 'hr_sip_item_1',
          productCode: 'PUL-GALV-516',
          productName: '5/16 Pul Galvaniz Kaplama',
          quantity: 200,
          price: 58,
          vatRate: 20,
          vatType: 'excluding',
          deliveries: []
        }
      ]
    }
  ],
  talepler: [
    { id: 'hr_r_1', productName: 'Şeffaf Koli Bandı 45x100m', productCode: 'BND-KOL-SFT', quantity: 200, urgency: 'Normal', requestor: 'Paketleme ve Sevkiyat', notes: 'Bant stok seviyesi emniyetin altına düştü', date: '2026-06-26', status: 'Beklemede' }
  ],
  cariHareketleri: [],
  fasonIsler: [],
  plannedOrders: [],
  mutabakatlar: []
};

const SEED_DATASET_MAP: Record<IndustrySeedType, IndustrySeedDataset> = {
  textile: TEXTILE_SEED_DATASET,
  metal: METAL_SEED_DATASET,
  hirdavat_ambalaj_yay: HIRDAVAT_AMBALAJ_YAY_SEED_DATASET
};

export function buildIndustrySeedDataset(type: IndustrySeedType): IndustrySeedDataset {
  return structuredClone(SEED_DATASET_MAP[type]);
}

export function getIndustrySeedSuccessMessage(type: IndustrySeedType, append: boolean): string {
  return `${type.toUpperCase()} sektörü test senaryosu veritabanına ${append ? 'eklendi' : 'sıfırdan yüklendi'}!`;
}
