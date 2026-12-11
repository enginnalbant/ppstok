import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { pdfSafe } from '../../../core/pdf/pdf-font.utils';
import { PlannedOrder, Requisition } from '../../../models';

export interface SupplierFormExportItem {
  productName: string;
  productCode: string;
  quantity: number;
  price: number;
  total: number;
}

function downloadCsvFile(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportSupplierFormToExcel(
  supplier: string,
  items: SupplierFormExportItem[],
  subtotal: number,
  vat: number,
  grandTotal: number
): void {
  if (!supplier || !items || items.length === 0) return;

  let csvContent = '\uFEFF';
  csvContent += 'Malzeme Kodu;Malzeme Tanımı;Planlanan Miktar;Birim Teklif Fiyatı;Toplam Tutar\r\n';

  items.forEach(it => {
    const code = it.productCode || 'STK-GENEL';
    const name = it.productName.replace(/;/g, ',');
    csvContent += `${code};${name};${it.quantity};${it.price.toFixed(2)};${it.total.toFixed(2)}\r\n`;
  });

  csvContent += '\r\n';
  csvContent += `;;;Ara Toplam (KDV Hariç);${subtotal.toFixed(2)}\r\n`;
  csvContent += `;;;KDV (%20);${vat.toFixed(2)}\r\n`;
  csvContent += `;;;Genel Toplam;${grandTotal.toFixed(2)}\r\n`;

  downloadCsvFile(csvContent, `Siparis_Teklif_Formu_${supplier.replace(/\s+/g, '_')}.csv`);
}

export function exportApprovalMatrixToExcel(
  activeGroup: PlannedOrder,
  suppliers: string[],
  selectedMapping: Record<string, number>,
  totalSelected: number
): void {
  let csvContent = '\uFEFF';
  const headers = ['Ürün Kodu', 'Ürün Adı', 'Miktar', 'Birim'];
  suppliers.forEach(s => headers.push(`${s} Teklifi`));
  headers.push('Seçilen Tedarikçi', 'Seçilen Birim Fiyat', 'Satır Toplamı');
  csvContent += headers.join(';') + '\r\n';

  activeGroup.items.forEach(item => {
    const row: string[] = [
      item.productCode || 'STK-GENEL',
      (item.productName || '').replace(/;/g, ','),
      String(item.quantity),
      activeGroup.currency || '₺'
    ];

    suppliers.forEach(s => {
      const q = item.quotes?.find(quote => quote.supplier === s);
      row.push(q ? q.price.toFixed(2) : '-');
    });

    const sChoice = selectedMapping[item.id];
    if (sChoice !== undefined && item.quotes?.[sChoice]) {
      const chosenQuote = item.quotes[sChoice];
      row.push(chosenQuote.supplier.replace(/;/g, ','));
      row.push(chosenQuote.price.toFixed(2));
      row.push((item.quantity * chosenQuote.price).toFixed(2));
    } else {
      row.push('-', '-', '-');
    }

    csvContent += row.join(';') + '\r\n';
  });

  csvContent += '\r\n';
  csvContent += `;;;;;Ara Toplam;;;${totalSelected.toFixed(2)} ${activeGroup.currency || '₺'}\r\n`;

  downloadCsvFile(csvContent, `Teklif_Karsilastirma_Matrisi_${activeGroup.title.replace(/\s+/g, '_')}.csv`);
}

export function exportRequisitionsListToPdf(requisitions: Requisition[]): void {
  const safe = (str: string) => pdfSafe(str, false);
  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.setTextColor(30, 41, 59);
  doc.text(safe('SATINALMA TALEPLERI VE GEREKSINIMLER RAPORU'), 14, 20);

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  const todayStr = new Date().toLocaleDateString('tr-TR');
  doc.text(safe(`Rapor Tarihi: ${todayStr}`), 14, 27);
  doc.text(safe(`Toplam Kayit Sayisi: ${requisitions.length}`), 14, 32);

  const headers = [
    ['Tarih', 'Ürün Adı', 'Kod / SKU', 'Miktar', 'Talep Sahibi', 'Aciliyet', 'Durum'].map(safe)
  ];
  const rows = requisitions.map(r => [
    r.date,
    safe(r.productName),
    safe(r.productCode || '-'),
    `${r.quantity} Adet`,
    safe(r.requestor || '-'),
    safe(r.urgency),
    safe(r.status)
  ]);

  autoTable(doc, {
    startY: 38,
    head: headers,
    body: rows,
    theme: 'grid',
    headStyles: { fillColor: [249, 115, 22] },
    styles: { fontSize: 8 }
  });

  doc.save(`SATINALMA_TALEPLERI_${new Date().toISOString().split('T')[0]}.pdf`);
}
