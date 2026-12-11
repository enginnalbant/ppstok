import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { LocalDbService } from '../services/local-db.service';

@Component({
  selector: 'app-local-db-json-editor',
  imports: [MatIconModule],
  templateUrl: './local-db-json-editor.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LocalDbJsonEditorComponent {
  readonly localDb = inject(LocalDbService);
}
