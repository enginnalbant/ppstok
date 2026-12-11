import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { MalKabulService } from '../services/mal-kabul.service';
import { MalKabulSiparisFormComponent } from './mal-kabul-siparis-form.component';

@Component({
  selector: 'app-mal-kabul-siparis',
  imports: [MatIconModule, MalKabulSiparisFormComponent],
  templateUrl: './mal-kabul-siparis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MalKabulSiparisComponent {
  readonly store = inject(AppStoreService);
  readonly mk = inject(MalKabulService);
}
