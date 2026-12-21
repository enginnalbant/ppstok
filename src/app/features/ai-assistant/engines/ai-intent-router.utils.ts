import type {
  Cari,
  CariMovement,
  PurchaseQuotationComparison,
  Requisition,
  Siparis,
  StokKarti,
  SubcontractingWork
} from '../../../models';

export type BiQueryIntent =
  | 'stock_critical'
  | 'orders_open'
  | 'cari_balance'
  | 'fason_status'
  | 'quotes_compare'
  | 'repo_architecture'
  | 'executive_overview';

export interface LiveBusinessSnapshot {
  stocks: StokKarti[];
  orders: Siparis[];
  cariler: Cari[];
  cariMovements: CariMovement[];
  fasonIsler: SubcontractingWork[];
  quotations: PurchaseQuotationComparison[];
  requisitions: Requisition[];
}

export const QUICK_OPERATIONAL_PROMPTS: readonly string[] = [
  'Kritik stok seviyesinin altındaki ürünleri ve eksik miktarları analiz et',
  'Açık satınalma siparişlerini ve bekleyen teslimatları özetle',
  'Cari hesap bakiyelerini borç/alacak dağılımıyla grafikle göster',
  'Fason işlerin son durumunu ve fasoncudaki bekleyen adetleri raporla',
  'Tedarikçi tekliflerini 3’lü karşılaştırma ile incele',
  'Proje klasör ağacını, doküman haritasını ve servis ilişkilerini göster',
  'Genel işletme özetini ve acil operasyonel aksiyonları çıkar'
] as const;

export function classifyBusinessIntent(rawQuery: string): BiQueryIntent {
  const q = rawQuery.toLocaleLowerCase('tr-TR');
  if (/(klasör|dizin|dosya ağac|dosya yapıs|hangi dosya|mimari.*(graf|graph|harita)|doküman harita|dokümantasyon|\breadme\b|\badr\b|runbook|rust crate|python servis|tree index|kod taban|proje ağac|proje yapıs|klasör yapıs)/.test(q)) {
    return 'repo_architecture';
  }
  if (/(fason|fasoncu|taşeron|subcontract)/.test(q)) return 'fason_status';
  if (/(teklif|rfq|karşılaştır|kıyasla|en uygun tedarikçi)/.test(q)) return 'quotes_compare';
  if (/(cari|bakiye|borç|alacak|ödeme|vade|ekstre|mutabakat)/.test(q)) return 'cari_balance';
  if (/(sipariş|teslimat|geciken|açık sipariş|satınalma)/.test(q) && !/(stok|emniyet|kritik stok)/.test(q)) {
    return 'orders_open';
  }
  if (/(stok|emniyet|kritik|depo|tüken|ürün|malzeme|envanter)/.test(q)) return 'stock_critical';
  return 'executive_overview';
}

export function serializeSnapshotForAgent(snap: LiveBusinessSnapshot): Record<string, unknown> {
  return {
    stocks: snap.stocks.slice(0, 80).map(s => ({
      id: s.id,
      productCode: s.productCode,
      productName: s.productName,
      quantity: s.initialQty ?? 0,
      safetyStock: s.safetyStock ?? 0,
      unit: s.unit
    })),
    orders: snap.orders.slice(0, 50).map(o => ({
      id: o.id,
      orderNo: o.orderNo,
      cariId: o.cariId,
      date: o.date,
      status: o.siparisDurumu,
      cancelled: Boolean(o.cancelled),
      itemCount: o.items?.length ?? 0
    })),
    accounts: snap.cariler.slice(0, 50).map(c => ({ id: c.id, name: c.name })),
    subcontracting: snap.fasonIsler.slice(0, 50).map(f => ({
      id: f.id,
      fasonNo: f.fasonNo,
      productName: f.productName,
      quantity: f.quantity,
      receivedQty: f.receivedQty ?? 0,
      status: f.status,
      subcontractorName: f.subcontractorName
    }))
  };
}
