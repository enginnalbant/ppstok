import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { LocalDbService } from '../services/local-db.service';

@Component({
  selector: 'app-local-db-stats',
  imports: [MatIconModule],
  templateUrl: './local-db-stats.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LocalDbStatsComponent {
  readonly localDb = inject(LocalDbService);
}
