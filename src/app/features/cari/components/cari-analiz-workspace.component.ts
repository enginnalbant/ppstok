import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { CariService } from '../services/cari.service';

@Component({
  selector: 'app-cari-analiz-workspace',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './cari-analiz-workspace.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CariAnalizWorkspaceComponent {
  readonly cari = inject(CariService);
}
