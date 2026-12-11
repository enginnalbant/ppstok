import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';

@Component({
  selector: 'app-pi-evaluation',
  standalone: true,
  imports: [],
  templateUrl: './pi-evaluation.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiEvaluationComponent {
  readonly pi = inject(ProductIntelligenceService);

  runBenchmark(): void {
    this.pi.runEvaluation();
    this.pi.governance.notify('Zorunlu Senaryolar A–G ve kıyaslama metrikleri yeniden hesaplandı.');
  }
}
