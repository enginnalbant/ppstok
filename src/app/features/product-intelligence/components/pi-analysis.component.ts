import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';

@Component({
  selector: 'app-pi-analysis',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './pi-analysis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiAnalysisComponent {
  readonly pi = inject(ProductIntelligenceService);

  readonly productNameInput = signal<string>('Bombe Başlı Paslanmaz Çelik Vida M8x30 DIN 7985');
  readonly descriptionInput = signal<string>('A2 kalite metrik makine vidası');
  readonly skuInput = signal<string>('VD-M8-30');

  readonly presets = [
    { label: 'DIN 7985 Paslanmaz Vida', name: 'Bombe Başlı Paslanmaz Çelik Vida M8x30 DIN 7985', desc: 'A2 kalite metrik makine vidası' },
    { label: 'Footbar Dış Somun (Aile Önceliği)', name: 'FOOTBAR DIS SOMUN', desc: 'Yedek parça makine ailesi önceliği' },
    { label: 'Cadillac Reformer', name: 'Combo Cadillac Reformer', desc: 'Stüdyo tipi ahşap pilates ekipmanı' },
    { label: 'Reformer Yay Seti (Aksesuar)', name: 'Reformer Yay Seti', desc: '5 adet direnç yayı yedek aksesuar' },
    { label: 'Çelişkili Bağlam (Senaryo G)', name: 'Bombe Başlı Vida M8x30', desc: 'DIN 934 Altı Köşe Somun Paslanmaz Çelik' }
  ];

  runAnalysis(): void {
    const name = this.productNameInput().trim();
    if (!name) return;
    this.pi.analyzeCustomProduct({
      productId: `inspect-${Date.now().toString(36)}`,
      productName: name,
      description: this.descriptionInput().trim() || undefined,
      sku: this.skuInput().trim() || undefined
    });
  }

  applyPreset(p: { name: string; desc: string }): void {
    this.productNameInput.set(p.name);
    this.descriptionInput.set(p.desc);
    this.runAnalysis();
  }
}
