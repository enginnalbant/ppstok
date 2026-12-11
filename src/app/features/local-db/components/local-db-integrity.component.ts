import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { LocalDbService } from '../services/local-db.service';

@Component({
  selector: 'app-local-db-integrity',
  imports: [MatIconModule],
  templateUrl: './local-db-integrity.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LocalDbIntegrityComponent {
  readonly localDb = inject(LocalDbService);
}
