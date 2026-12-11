import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AppUiService } from '../../../core/state/app-ui.service';
import { CariService } from '../../cari/cari.barrel';
import { DashboardService } from '../services/dashboard.service';

@Component({
  selector: 'app-dashboard-detail-performance',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dashboard-detail-performance.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class DashboardDetailPerformanceComponent {
  readonly dashboard = inject(DashboardService);
  readonly ui = inject(AppUiService);
  readonly cari = inject(CariService);
}
