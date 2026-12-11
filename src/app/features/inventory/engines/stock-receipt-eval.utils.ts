import type {
  InventoryCounter, InventoryOperationType, InventorySettings, StockReceipt, StokHareketi, StokKarti
} from '../../../models';

export type WizardMovementChoice = 'Giriş' | 'Çıkış' | 'Düzeltme' | 'İade' | 'Transfer';

export interface WizardDraftLine {
  part: StokKarti;
  quantity: number;
}

export interface EvaluatedReceiptLine {
  part: StokKarti;
  currentStock: number;
  inputQty: number;
  delta: number;
  expectedStock: number;
  direction: 'IN' | 'OUT' | 'ADJUST';
  status: 'valid' | 'warning' | 'error';
  message: string;
}

export interface ReceiptEvaluationSummary {
  lines: EvaluatedReceiptLine[];
  itemCount: number;
  totalMovementQty: number;
  warningCount: number;
  errorCount: number;
  canSubmit: boolean;
  blockReason?: string;
}

export function formatReceiptNumber(year: number, seq: number): string {
  return `STK-HRK-${year}-${String(Math.max(1, seq)).padStart(4, '0')}`;
}

export function extractMaxReceiptSeq(
  year: number,
  receipts: StockReceipt[],
  movements: StokHareketi[],
  counters: InventoryCounter[]
): number {
  const prefix = `STK-HRK-${year}-`;
  let maxSeq = counters.find(c => c.year === year)?.lastSeq ?? 0;
  for (const r of receipts) {
    if (r.receiptNumber?.startsWith(prefix)) {
      const n = Number(r.receiptNumber.slice(prefix.length));
      if (Number.isFinite(n) && n <= 99999 && n > maxSeq) maxSeq = n;
    }
  }
  for (const m of movements) {
    if (m.fisNo?.startsWith(prefix)) {
      const n = Number(m.fisNo.slice(prefix.length));
      if (Number.isFinite(n) && n <= 99999 && n > maxSeq) maxSeq = n;
    }
  }
  return maxSeq;
}

export function formatIstanbulDateTime(date: Date = new Date()): { iso: string; dateOnly: string; displayDateTime: string } {
  const iso = date.toISOString();
  const dateOnly = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(date);
  const displayDateTime = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  }).format(date);
  return { iso, dateOnly, displayDateTime };
}

export function mapWizardChoiceToOperation(choice: WizardMovementChoice): InventoryOperationType | null {
  if (choice === 'Giriş') return 'RECEIVE';
  if (choice === 'Çıkış' || choice === 'İade') return 'ISSUE';
  if (choice === 'Düzeltme') return 'ADJUST';
  return null;
}

export function evaluateReceiptDraftLines(
  choice: WizardMovementChoice,
  drafts: WizardDraftLine[],
  liveParts: Map<string, StokKarti> | StokKarti[],
  settings: Pick<InventorySettings, 'allowNegativeStock'>
): ReceiptEvaluationSummary {
  if (choice === 'Transfer') {
    return {
      lines: [], itemCount: drafts.length, totalMovementQty: 0, warningCount: 0, errorCount: 1,
      canSubmit: false, blockReason: 'Depo transferi modülü henüz devre dışı; depo yönetimi aktifleştirildiğinde açılacaktır.'
    };
  }
  const partMap = Array.isArray(liveParts) ? new Map(liveParts.map(p => [p.id, p])) : liveParts;
  const seen = new Set<string>();
  let warningCount = 0;
  let errorCount = 0;
  let totalMovementQty = 0;

  const lines: EvaluatedReceiptLine[] = drafts.map(d => {
    const live = partMap.get(d.part.id);
    const currentStock = live?.initialQty ?? d.part.initialQty ?? 0;
    const qty = Number(d.quantity);
    let status: EvaluatedReceiptLine['status'] = 'valid';
    let message = 'İşlem geçerli';
    let delta = 0;
    let expectedStock = currentStock;
    let direction: EvaluatedReceiptLine['direction'] = 'IN';

    if (!live || live.archived) {
      status = 'error';
      message = live?.archived ? 'Ürün arşivlenmiş; işleme kapatıldı.' : 'Ürün veritabanında bulunamadı.';
    } else if (seen.has(d.part.id)) {
      status = 'error';
      message = 'Yinelenen ürün satırı.';
    } else if (!Number.isFinite(qty) || (choice !== 'Düzeltme' && qty <= 0) || (choice === 'Düzeltme' && qty < 0)) {
      status = 'error';
      message = choice === 'Düzeltme' ? 'Sayım miktarı 0 veya pozitif olmalıdır.' : 'Miktar pozitif bir sayı olmalıdır.';
    } else if (choice === 'Giriş') {
      delta = qty; expectedStock = currentStock + qty; direction = 'IN'; totalMovementQty += qty;
    } else if (choice === 'Çıkış' || choice === 'İade') {
      delta = -qty; expectedStock = currentStock - qty; direction = 'OUT'; totalMovementQty += qty;
      if (!settings.allowNegativeStock && expectedStock < 0) {
        status = 'error';
        message = `Yetersiz stok (Mevcut: ${currentStock} ${live.unit}, İstenen: ${qty}).`;
      } else if (expectedStock <= (live.safetyStock || 0)) {
        status = 'warning';
        message = expectedStock < 0 ? 'Negatif stok oluşacak.' : `İşlem sonrası emniyet stoğu (${live.safetyStock}) altına düşer.`;
      }
    } else {
      delta = qty - currentStock; expectedStock = qty; direction = 'ADJUST'; totalMovementQty += Math.abs(delta);
      if (delta === 0) { status = 'warning'; message = 'Sayılan miktar mevcut stok ile aynı (fark 0).'; }
      else { message = `Fark: ${delta > 0 ? '+' : ''}${delta} ${live.unit}`; }
    }
    seen.add(d.part.id);
    if (status === 'error') errorCount++;
    if (status === 'warning') warningCount++;
    return { part: live || d.part, currentStock, inputQty: qty, delta, expectedStock, direction, status, message };
  });

  const canSubmit = lines.length > 0 && errorCount === 0;
  return {
    lines, itemCount: lines.length, totalMovementQty, warningCount, errorCount, canSubmit,
    blockReason: lines.length === 0 ? 'En az bir ürün seçilmelidir.' : errorCount > 0 ? `${errorCount} satırda doğrulama hatası var.` : undefined
  };
}
