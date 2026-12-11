import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ProductIntelligenceService } from '../../core/product-intelligence/product-intelligence.service';
import { PiAnalysisComponent } from './components/pi-analysis.component';
import { PiAuditComponent } from './components/pi-audit.component';
import { PiCategoriesComponent } from './components/pi-categories.component';
import { PiDiscoveryComponent } from './components/pi-discovery.component';
import { PiEvaluationComponent } from './components/pi-evaluation.component';
import { PiGraphComponent } from './components/pi-graph.component';
import { PiLearningComponent } from './components/pi-learning.component';
import { PiModelsComponent } from './components/pi-models.component';
import { PiOverviewComponent } from './components/pi-overview.component';
import { PiPoliciesComponent } from './components/pi-policies.component';
import { PiQueueComponent } from './components/pi-queue.component';

export type PiCenterSection =
  | 'overview'
  | 'analysis'
  | 'queue'
  | 'discovery'
  | 'categories'
  | 'graph'
  | 'learning'
  | 'models'
  | 'policies'
  | 'evaluation'
  | 'audit';

@Component({
  selector: 'app-product-intelligence-tab',
  standalone: true,
  imports: [
    MatIconModule,
    PiOverviewComponent,
    PiAnalysisComponent,
    PiQueueComponent,
    PiDiscoveryComponent,
    PiCategoriesComponent,
    PiGraphComponent,
    PiLearningComponent,
    PiModelsComponent,
    PiPoliciesComponent,
    PiEvaluationComponent,
    PiAuditComponent
  ],
  templateUrl: './product-intelligence-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductIntelligenceTabComponent {
  readonly pi = inject(ProductIntelligenceService);
  readonly activeSection = signal<PiCenterSection>('overview');

  readonly sections: Array<{ id: PiCenterSection; label: string; icon: string }> = [
    { id: 'overview', label: 'Genel Bakış', icon: 'dashboard' },
    { id: 'analysis', label: 'Ürün Analizi', icon: 'biotech' },
    { id: 'queue', label: 'Sınıflandırma Kuyruğu', icon: 'fact_check' },
    { id: 'discovery', label: 'Ürün Ailesi Keşfi', icon: 'hub' },
    { id: 'categories', label: 'Kategori Yönetimi', icon: 'account_tree' },
    { id: 'graph', label: 'Bilgi Grafiği', icon: 'share' },
    { id: 'learning', label: 'Öğrenme & Geri Bildirim', icon: 'psychology' },
    { id: 'models', label: 'Model Yönetimi', icon: 'memory' },
    { id: 'policies', label: 'Kurallar & Politikalar', icon: 'gavel' },
    { id: 'evaluation', label: 'Değerlendirme', icon: 'assessment' },
    { id: 'audit', label: 'Denetim Geçmişi', icon: 'history' }
  ];

  setSection(id: string): void {
    this.activeSection.set(id as PiCenterSection);
  }
}
