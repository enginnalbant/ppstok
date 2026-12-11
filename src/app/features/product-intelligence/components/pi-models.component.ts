import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';

@Component({
  selector: 'app-pi-models',
  standalone: true,
  imports: [],
  templateUrl: './pi-models.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiModelsComponent {
  readonly pi = inject(ProductIntelligenceService);

  saveEndpoint(url: string): void {
    this.pi.apiEndpointUrl.set(url.trim());
    this.pi.governance.notify('Axum API uç nokta adresi güncellendi.');
  }
}
