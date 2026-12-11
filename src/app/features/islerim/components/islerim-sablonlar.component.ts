import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TemplatesService } from '../services/templates.service';
import { IslerimTemplateCardComponent } from './islerim-template-card.component';
import { IslerimAddTemplateModalComponent } from './islerim-add-template-modal.component';

@Component({
  selector: 'app-islerim-sablonlar',
  imports: [MatIconModule, IslerimTemplateCardComponent, IslerimAddTemplateModalComponent],
  templateUrl: './islerim-sablonlar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimSablonlarComponent {
  readonly templates = inject(TemplatesService);
}
