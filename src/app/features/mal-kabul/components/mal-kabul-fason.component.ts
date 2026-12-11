import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MalKabulService } from '../services/mal-kabul.service';

@Component({
  selector: 'app-mal-kabul-fason',
  imports: [MatIconModule],
  templateUrl: './mal-kabul-fason.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MalKabulFasonComponent {
  readonly mk = inject(MalKabulService);
}
