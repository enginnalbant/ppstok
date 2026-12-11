import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { LocalDbService } from '../services/local-db.service';

@Component({
  selector: 'app-local-db-seeder',
  imports: [MatIconModule],
  templateUrl: './local-db-seeder.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LocalDbSeederComponent {
  readonly localDb = inject(LocalDbService);
}
