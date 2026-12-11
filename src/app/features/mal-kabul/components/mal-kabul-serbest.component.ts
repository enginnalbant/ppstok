import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { MalKabulService } from '../services/mal-kabul.service';
import { MalKabulSerbestItemFormComponent } from './mal-kabul-serbest-item-form.component';

@Component({
  selector: 'app-mal-kabul-serbest',
  imports: [MatIconModule, MalKabulSerbestItemFormComponent],
  templateUrl: './mal-kabul-serbest.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MalKabulSerbestComponent {
  readonly store = inject(AppStoreService);
  readonly mk = inject(MalKabulService);
}
