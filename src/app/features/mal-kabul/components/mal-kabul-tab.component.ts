import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MalKabulService } from '../services/mal-kabul.service';
import { MalKabulSiparisComponent } from './mal-kabul-siparis.component';
import { MalKabulFasonComponent } from './mal-kabul-fason.component';
import { MalKabulSerbestComponent } from './mal-kabul-serbest.component';

@Component({
  selector: 'app-mal-kabul-tab',
  imports: [MatIconModule, MalKabulSiparisComponent, MalKabulFasonComponent, MalKabulSerbestComponent],
  templateUrl: './mal-kabul-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MalKabulTabComponent {
  readonly mk = inject(MalKabulService);
}
