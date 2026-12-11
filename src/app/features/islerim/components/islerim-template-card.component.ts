import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ResponseTemplate } from '../../../core/state/app-store.service';
import { TemplatesService } from '../services/templates.service';

@Component({
  selector: 'app-islerim-template-card',
  imports: [MatIconModule],
  templateUrl: './islerim-template-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class IslerimTemplateCardComponent {
  readonly templates = inject(TemplatesService);
  readonly template = input.required<ResponseTemplate>();
}
