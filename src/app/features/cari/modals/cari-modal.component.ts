import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { CariService } from '../services/cari.service';

@Component({
  selector: 'app-cari-modal',
  imports: [ReactiveFormsModule, MatIconModule],
  templateUrl: './cari-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CariModalComponent {
  readonly cari = inject(CariService);
}
