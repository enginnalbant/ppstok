import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AisrpCatalogKnowledgeService } from '../../../core/aisrp/services/aisrp-catalog-knowledge.service';
import { AisrpReferenceCatalogService } from '../../../core/aisrp/services/aisrp-reference-catalog.service';
import type { GatewayResolution } from '../../../core/aisrp/catalog-knowledge/catalog-knowledge.barrel';

export type KnowledgeScreen = 'overview' | 'codes' | 'language' | 'attributes' | 'graph' | 'learning' | 'indexes';

@Component({
  selector: 'app-aisrp-catalog-manager',
  imports: [MatIconModule],
  templateUrl: './aisrp-catalog-manager.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AisrpCatalogManagerComponent {
  readonly svc = inject(AisrpCatalogKnowledgeService);
  readonly refCatalog = inject(AisrpReferenceCatalogService);

  readonly activeScreen = signal<KnowledgeScreen>('overview');
  readonly testQuery = signal('PP010101010000');
  readonly attrInput = signal('BMB BŞL VİDA M8X80 ZN');
  readonly fbInput = signal('020101010000');
  readonly fbCode = signal('PP020101010000');

  readonly screens: readonly { id: KnowledgeScreen; label: string; icon: string }[] = [
    { id: 'overview', label: '1. Katalog Özeti', icon: 'dashboard' },
    { id: 'codes', label: '2. Kod Zekâsı', icon: 'qr_code_2' },
    { id: 'language', label: '3. Ürün Dili', icon: 'translate' },
    { id: 'attributes', label: '4. Nitelikler', icon: 'tune' },
    { id: 'graph', label: '5. Bilgi Grafı', icon: 'hub' },
    { id: 'learning', label: '6. AI Öğrenme', icon: 'school' },
    { id: 'indexes', label: '7. İndeks & Sürüm', icon: 'storage' },
  ];

  readonly testResult = computed<GatewayResolution>(() => this.svc.testResolve(this.testQuery()));
  readonly parsedAttrs = computed(() => this.svc.parseAttributes(this.attrInput()));

  setScreen(screen: KnowledgeScreen): void {
    this.activeScreen.set(screen);
  }

  submitFeedback(): void {
    if (!this.fbInput().trim() || !this.fbCode().trim()) return;
    this.svc.addFeedback(this.fbInput().trim(), this.fbCode().trim(), 'manual_review');
  }
}
