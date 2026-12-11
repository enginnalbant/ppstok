import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { FasonService } from '../services/fason.service';

@Component({
  selector: 'app-fason-sidebar',
  imports: [MatIconModule],
  templateUrl: './fason-sidebar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FasonSidebarComponent {
  readonly store = inject(AppStoreService);
  readonly fason = inject(FasonService);
}
