import { ChangeDetectionStrategy, Component, HostListener, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { LocalDbExplorerComponent } from '../components/local-db-explorer.component';
import { LocalDbIntegrityComponent } from '../components/local-db-integrity.component';
import { LocalDbSeederComponent } from '../components/local-db-seeder.component';
import { LocalDbStatsComponent } from '../components/local-db-stats.component';
import { LocalDbService } from '../services/local-db.service';

@Component({
  selector: 'app-local-db-modal',
  imports: [
    MatIconModule,
    LocalDbStatsComponent,
    LocalDbExplorerComponent,
    LocalDbIntegrityComponent,
    LocalDbSeederComponent
  ],
  templateUrl: './local-db-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LocalDbModalComponent {
  readonly localDb = inject(LocalDbService);

  @HostListener('window:keydown.escape')
  onEscape(): void {
    if (this.localDb.isLocalDbModalOpen()) this.localDb.isLocalDbModalOpen.set(false);
  }
}
