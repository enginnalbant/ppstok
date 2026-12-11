import { Injectable, inject, signal } from '@angular/core';
import {
  BulkImportFeedback,
  BulkImportType,
  processBulkImportData
} from '../../../core/import-export/bulk-import.utils';
import { AppStoreService } from '../../../core/state/app-store.service';

const STOK_DOWNLOAD_TEMPLATE =
  'productCode;productName;unit;safetyStock;initialQty;notes\n' +
  'STK-YL-701;Penye Pamuk İpliği 30/1;Kg;250;1200;DOSAB Boyahane için ayrılan ham iplik penye grubu\n' +
  'STK-PL-902;Süprem Örme Kumaş;Kg;500;3400;Reaktif boyalı süprem rulo kumaşlar\n' +
  'STK-CNC-882;Alüminyum 6061 Çubuk;Metre;50;150;CNC Freze torna fason işleme parçası';

const CARI_DOWNLOAD_TEMPLATE =
  'name;phone;address;taxNo\n' +
  'Nalbantoğlu Sanayi ve Ticaret Ltd. Şti.;0224 444 11 22;DOSAB Ihlamur Sk. No: 12 Osmangazi, Bursa;8887776655\n' +
  'Alkan Isıl İşlem Sanayi A.Ş.;0216 333 44 55;Dudullu Organize Sanayi Bölgesi 2. Cd. No:8, İstanbul;1112223334\n' +
  'Seçkin Örme Tekstil Boyahanesi;0224 222 33 44;Yıldırım Sanayi Bölgesi No:43, Bursa;5556667778';

const STOK_CLIPBOARD_TEMPLATE =
  'productCode;productName;unit;safetyStock;initialQty;notes\n' +
  'STK-YL-701;Penye Pamuk İpliği 30/1;Kg;250;1200;DOSAB Boyahane için ayrılan ham iplik penye grubu\n' +
  'STK-PL-902;Süprem Örme Kumaş;Kg;500;3400;Reaktif boyalı süprem rulo kumaşlar';

const CARI_CLIPBOARD_TEMPLATE =
  'name;phone;address;taxNo\n' +
  'Nalbantoğlu Sanayi ve Ticaret Ltd. Şti.;0224 444 11 22;DOSAB Ihlamur Sk. No: 12 Osmangazi, Bursa;8887776655\n' +
  'Alkan Isıl İşlem Sanayi A.Ş.;0216 333 44 55;Dudullu Organize Sanayi Bölgesi 2. Cd. No:8, İstanbul;1112223334';

@Injectable({ providedIn: 'root' })
export class BulkImportService {
  private readonly store = inject(AppStoreService);

  readonly isBulkImportModalOpen = signal<boolean>(false);
  readonly bulkImportType = signal<BulkImportType>('stok');
  readonly bulkInputText = signal<string>('');
  readonly bulkImportFeedback = signal<BulkImportFeedback | null>(null);
  readonly bulkDragOver = signal<boolean>(false);

  openBulkImportModal(type: BulkImportType): void {
    this.bulkImportType.set(type);
    this.bulkInputText.set('');
    this.bulkImportFeedback.set(null);
    this.isBulkImportModalOpen.set(true);
  }

  downloadImportTemplate(type: BulkImportType): void {
    const content = type === 'stok' ? STOK_DOWNLOAD_TEMPLATE : CARI_DOWNLOAD_TEMPLATE;
    const filename = type === 'stok' ? 'toplu_stok_sablonu.csv' : 'toplu_cari_sablonu.csv';
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  copyTemplateToClipboard(type: BulkImportType): void {
    const content = type === 'stok' ? STOK_CLIPBOARD_TEMPLATE : CARI_CLIPBOARD_TEMPLATE;
    navigator.clipboard.writeText(content).then(() => {
      alert('Şablon panoya kopyalandı! Bu formatta düzenleyip yapıştırarak toplu içe aktarım yapabilirsiniz.');
    });
  }

  handleBulkFileDrop(event: DragEvent): void {
    event.preventDefault();
    this.bulkDragOver.set(false);
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      this.readAndSetBulkFile(event.dataTransfer.files[0]);
    }
  }

  handleBulkFileSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.readAndSetBulkFile(input.files[0]);
    }
  }

  readAndSetBulkFile(file: File): void {
    const reader = new FileReader();
    reader.onload = e => {
      const arrayBuffer = e.target?.result as ArrayBuffer;
      if (!arrayBuffer) return;
      let text = '';
      try {
        const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
        text = utf8Decoder.decode(new Uint8Array(arrayBuffer));
      } catch {
        const winDecoder = new TextDecoder('windows-1254');
        text = winDecoder.decode(new Uint8Array(arrayBuffer));
      }
      this.bulkInputText.set(text);
      this.bulkImportFeedback.set(null);
    };
    reader.readAsArrayBuffer(file);
  }

  async processBulkImport(): Promise<void> {
    const result = processBulkImportData(
      this.bulkInputText(),
      this.bulkImportType(),
      this.store.stokKartlari(),
      this.store.cariler()
    );
    this.bulkImportFeedback.set(result.feedback);
    if (!result.feedback.success) return;

    if (result.stocks && result.stocks.length > 0) {
      await this.store.db.saveStoklar(result.stocks);
    }
    if (result.cariler && result.cariler.length > 0) {
      await this.store.db.saveCariler(result.cariler);
    }
  }
}
