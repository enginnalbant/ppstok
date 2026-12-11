import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';
import { PiPortSummaryComponent } from './pi-port-summary.component';

@Component({
  selector: 'app-pi-overview',
  standalone: true,
  imports: [MatIconModule, PiPortSummaryComponent],
  templateUrl: './pi-overview.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiOverviewComponent {
  readonly pi = inject(ProductIntelligenceService);
  readonly navigateSection = output<string>();
}
