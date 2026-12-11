export type PiConfidenceBand = 'HIGH' | 'MEDIUM' | 'LOW';

export type PiAuditFlagType =
  | 'EMIN_OLUNAMAYAN_ATAMA'
  | 'MUKERRER_KALEM'
  | 'STANDART_DISI_KOD'
  | 'NEGATIF_STOK';

export interface PiPortCsvRowInput {
  id: string;
  stockCode: string;
  productName: string;
  anaDepoQty: number;
}

export interface PiPortClassification {
  stockId: string;
  stockCode: string;
  productName: string;
  anaDepoQty: number;
  anaGrup: string;
  kategori: string;
  altKategori: string;
  variantNote: string;
  confidenceBand: PiConfidenceBand;
  reviewNote: string;
}

export interface PiPortAuditFlag {
  flagType: PiAuditFlagType;
  label: string;
  stockCode: string;
  productName: string;
  assignedPath: string;
  note: string;
}

export interface PiPortSummaryRow {
  anaGrup: string;
  kategori: string;
  altKategoriSummary: string;
  itemCount: number;
  stockedCount: number;
  negativeCount: number;
}

export interface PiPortDeepBreakdownRow {
  anaGrup: string;
  kategori: string;
  altKategori: string;
  itemCount: number;
  sampleProduct: string;
}
