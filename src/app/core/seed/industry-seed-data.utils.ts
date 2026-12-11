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

export type IndustrySeedType = 'textile' | 'metal' | 'hirdavat_ambalaj_yay';

export interface IndustrySeedDataset {
  cariler: Cari[];
  stoklar: StokKarti[];
  siparisler: Siparis[];
  talepler: Requisition[];
  cariHareketleri: CariMovement[];
  fasonIsler: SubcontractingWork[];
  plannedOrders: PlannedOrder[];
  mutabakatlar: MutabakatRecord[];
}

export const TEXTILE_SEED_DATASET: IndustrySeedDataset = {
  cariler: [
    { id: 'tx_c_1', name: 'Bursa İplik Büküm Sanayi A.Ş.', phone: '0224 215 1111', address: 'DOSAB, Bursa', taxNo: '1900011111', authorizedPerson: 'Süleyman Bükücü' },
    { id: 'tx_c_2', name: 'Güney Örme Kumaşçılık Ltd.', phone: '0224 215 2222', address: 'DOSAB, Bursa', taxNo: '1900022222', authorizedPerson: 'Nuri Örmeci' },
    { id: 'tx_c_3', name: 'Göksu Kimyasal Boyahane Sanayi', phone: '0224 335 1234', address: 'Gürsu OSB, Bursa', taxNo: '1900033333', authorizedPerson: 'Meltem Boyacı' },
    { id: 'tx_c_4', name: 'Moda Tekstil Konfeksiyon', phone: '0212 555 9999', address: 'Güneşli, İstanbul', taxNo: '3400099999', authorizedPerson: 'Deniz Tasarım' }
  ],
  stoklar: [
    { id: 'tx_s_1', productCode: 'IPL-30-1-PEN', productName: '30/1 Penye Pamuk İpliği', unit: 'Kg', safetyStock: 500, initialQty: 1200, notes: 'A Kalite %100 Pamuk ipliği', barcode: '868001000101', purchasePrice: 95, sellingPrice: 130, category: 'Hammadde' },
    { id: 'tx_s_2', productCode: 'KUM-HAM-SUP', productName: 'Ham Süprem Örgü Kumaş', unit: 'Kg', safetyStock: 1000, initialQty: 450, notes: 'Örgü makinesinden yeni inmiş ham kumaş', barcode: '868001000102', purchasePrice: 120, sellingPrice: 175, category: 'Yarı Mamul' },
    { id: 'tx_s_3', productCode: 'KUM-BOY-SUP', productName: 'Boyanmış Reaktif Siyah Süprem', unit: 'Kg', safetyStock: 500, initialQty: 0, notes: 'Enzimsiz boyalı bitmiş kumaş', barcode: '868001000103', purchasePrice: 180, sellingPrice: 260, category: 'Mamul' },
    { id: 'tx_s_4', productCode: 'AKC-FER-20', productName: 'Naylon Fermuar Siyah 20cm', unit: 'Adet', safetyStock: 2000, initialQty: 3500, notes: 'Konfeksiyon üretim sarf malzemesi', barcode: '868001000104', purchasePrice: 3.5, sellingPrice: 6, category: 'Malzeme' }
  ],
  siparisler: [
    {
      id: 'tx_sip_1', cariId: 'tx_c_4', date: '2026-06-25', orderNo: 'TX-SIP-2026-001', cariOrderNo: 'MODA-9912',
      vadeDays: 45, currency: '₺', notes: 'Konfeksiyon kumaş acil teslimat', siparisDurumu: 'Kısmi Teslim Edildi', cancelled: false,
      items: [
        {
          id: 'tx_sip_item_1', productCode: 'KUM-BOY-SUP', productName: 'Boyanmış Reaktif Siyah Süprem',
          quantity: 800, price: 240, vatRate: 10, vatType: 'excluding', discountRate: 3,
          deliveries: [{ id: 'tx_del_1', date: '2026-06-26', quantity: 300, note: 'İlk parti boyahane çıkışından sevk edildi' }]
        }
      ]
    }
  ],
  talepler: [
    { id: 'tx_r_1', productName: '30/1 Penye Pamuk İpliği', productCode: 'IPL-30-1-PEN', quantity: 1500, urgency: 'Yüksek', requestor: 'Örme Bölümü Şefliği', notes: 'Yeni örme siparişleri için iplik yetersiz', date: '2026-06-26', status: 'Beklemede' }
  ],
  cariHareketleri: [
    { id: 'tx_m_1', cariId: 'tx_c_1', date: '2026-06-24', dueDate: '2026-07-24', type: 'ALIŞ FATURASI', amount: 95000, currency: '₺', description: '1000 Kg Pamuk İpliği Alımı', documentNo: 'IPL-009412', direction: 'B' },
    { id: 'tx_m_2', cariId: 'tx_c_1', date: '2026-06-25', dueDate: '2026-06-25', type: 'ÖDEME', amount: 45000, currency: '₺', description: 'İplik Alımı Avansı', documentNo: 'BKN-8831', direction: 'A' }
  ],
  fasonIsler: [
    {
      id: 'tx_f_1', fasonNo: 'TX-FAS-001', cariFasonNo: 'GN-4421', productName: 'Ham Süprem Örgü Kumaş', productCode: 'KUM-HAM-SUP',
      quantity: 1000, receivedQty: 300, subcontractorId: 'tx_c_2', subcontractorName: 'Güney Örme Kumaşçılık Ltd.',
      sentDate: '2026-06-25', expectedDate: '2026-06-29', status: 'İŞLEMEDE', notes: '30/1 penye iplikler örmeye fason teslim edildi.'
    }
  ],
  plannedOrders: [],
  mutabakatlar: [
    { id: 'tx_mu_1', cariId: 'tx_c_1', period: '2026-06', ourBalance: 50000, supplierBalance: 50000, status: 'MUTABIK', notes: 'Bakiye mutabık kalındı.', updateDate: '2026-06-26' }
  ]
};

export const METAL_SEED_DATASET: IndustrySeedDataset = {
  cariler: [
    { id: 'mt_c_1', name: 'Alkan Isıl İşlem A.Ş.', phone: '0262 641 9900', address: 'GOSB, Kocaeli', taxNo: '2010012345', authorizedPerson: 'Rıza Alkan' },
    { id: 'mt_c_2', name: 'Ege Demir Çelik Sanayi Ticaret', phone: '0232 441 5566', address: 'Aliağa, İzmir', taxNo: '2010065432', authorizedPerson: 'Cem Özdemir' },
    { id: 'mt_c_3', name: 'TUSAŞ Yan Sanayi Hassas CNC A.Ş.', phone: '0312 811 0000', address: 'Kazan, Ankara', taxNo: '3120011111', authorizedPerson: 'Haluk Yıldız' },
    { id: 'mt_c_4', name: 'Elit Galvano Kaplama Sanayi', phone: '0212 485 8822', address: 'İkitelli, İstanbul', taxNo: '3420088888', authorizedPerson: 'Sarp Kaplamacı' }
  ],
  stoklar: [
    { id: 'mt_s_1', productCode: 'ALU-6061-LAMA', productName: 'Alüminyum 6061 Çubuk Lama', unit: 'Kg', safetyStock: 100, initialQty: 250, notes: 'Sertleştirilmiş Alüminyum Profil', barcode: '869002000201', purchasePrice: 140, sellingPrice: 210, category: 'Hammadde' },
    { id: 'mt_s_2', productCode: 'MTR-GVDE-FLN', productName: 'Hassas Motor Gövdesi Flanşlı', unit: 'Adet', safetyStock: 20, initialQty: 5, notes: 'CNC sonrası ara parça', barcode: '869002000202', purchasePrice: 450, sellingPrice: 750, category: 'Yarı Mamul' },
    { id: 'mt_s_3', productCode: 'TIT-6AL-4V-BLOK', productName: 'Titanyum Ti-6Al-4V Blok', unit: 'Kg', safetyStock: 50, initialQty: 75, notes: 'Havacılık sınıfı titanyum alaşım', barcode: '869002000203', purchasePrice: 950, sellingPrice: 1400, category: 'Hammadde' },
    { id: 'mt_s_4', productCode: 'CNC-KBR-UC', productName: 'CNC Karbür Kesici Uç APMT', unit: 'Adet', safetyStock: 50, initialQty: 120, notes: 'Talaşlı imalat sarf kesici takım', barcode: '869002000204', purchasePrice: 65, sellingPrice: 110, category: 'Sarf' }
  ],
  siparisler: [
    {
      id: 'mt_sip_1', cariId: 'mt_c_3', date: '2026-06-24', orderNo: 'MT-SIP-2026-002', cariOrderNo: 'TUSAS-CNC-09',
      vadeDays: 60, currency: '$', notes: 'Havacılık yan sanayi mil kovanı siparişi', siparisDurumu: 'Sipariş Verildi', cancelled: false,
      items: [
        {
          id: 'mt_sip_item_1', productCode: 'MTR-GVDE-FLN', productName: 'Hassas Motor Gövdesi Flanşlı',
          quantity: 50, price: 180, vatRate: 20, vatType: 'excluding', discountRate: 0, deliveries: []
        }
      ]
    }
  ],
  talepler: [],
  cariHareketleri: [
    { id: 'mt_m_1', cariId: 'mt_c_2', date: '2026-06-25', dueDate: '2026-08-25', type: 'ALIŞ FATURASI', amount: 15400, currency: '₺', description: 'Profil Çelik Tedariği Faturası', documentNo: 'FAT202600109', direction: 'B' }
  ],
  fasonIsler: [
    {
      id: 'mt_f_1', fasonNo: 'MT-FAS-005', cariFasonNo: 'ALK-982', productName: 'Fırınlanacak Motor Gövdesi', productCode: 'MTR-GVDE-FLN',
      quantity: 30, receivedQty: 0, subcontractorId: 'mt_c_1', subcontractorName: 'Alkan Isıl İşlem A.Ş.',
      sentDate: '2026-06-25', expectedDate: '2026-07-02', status: 'GÖNDERİLDİ', notes: 'Gerilim giderme tavlaması ve vakumlu ısıl işlem fırınlama'
    }
  ],
  plannedOrders: [],
  mutabakatlar: []
};
