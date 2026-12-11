import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TemplatesService } from '../services/templates.service';

@Component({
  selector: 'app-islerim-add-template-modal',
  imports: [MatIconModule],
  templateUrl: './islerim-add-template-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimAddTemplateModalComponent {
  readonly templates = inject(TemplatesService);

  saveNewTemplate(): void {
    void this.templates.addCustomTemplate(
      this.templates.newTemplateTitle(),
      this.templates.newTemplateCategory(),
      this.templates.newTemplateContent()
    );
    this.templates.newTemplateTitle.set('');
    this.templates.newTemplateContent.set('');
    this.templates.isAddTemplateModalOpen.set(false);
  }
}
