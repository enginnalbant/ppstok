import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { MalKabulService } from '../services/mal-kabul.service';

@Component({
  selector: 'app-mal-kabul-serbest-item-form',
  imports: [MatIconModule],
  templateUrl: './mal-kabul-serbest-item-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MalKabulSerbestItemFormComponent {
  readonly store = inject(AppStoreService);
  readonly mk = inject(MalKabulService);
}
