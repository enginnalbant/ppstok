import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { LocalDbService } from '../services/local-db.service';
import { LocalDbJsonEditorComponent } from './local-db-json-editor.component';

@Component({
  selector: 'app-local-db-explorer',
  imports: [MatIconModule, LocalDbJsonEditorComponent],
  templateUrl: './local-db-explorer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LocalDbExplorerComponent {
  readonly localDb = inject(LocalDbService);
}
