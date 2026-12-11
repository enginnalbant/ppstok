import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { PiCategoryNode } from '../../../models';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';

@Component({
  selector: 'app-pi-categories',
  standalone: true,
  imports: [],
  templateUrl: './pi-categories.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiCategoriesComponent {
  readonly pi = inject(ProductIntelligenceService);

  readonly newName = signal<string>('');
  readonly newFamily = signal<string>('Fasteners');
  readonly newIdentity = signal<string>('Screw');
  readonly newDesc = signal<string>('');
  readonly mergeSourceId = signal<string>('');
  readonly mergeTargetId = signal<string>('');

  submitProposal(): void {
    if (!this.newName().trim()) return;
    this.pi.governance.proposeCategory(this.newName(), this.newFamily(), [this.newIdentity()], this.newDesc());
    this.newName.set('');
    this.newDesc.set('');
  }

  previewArchive(cat: PiCategoryNode): void {
    this.pi.governance.openMutationPreview('ARCHIVE', this.pi.classifications(), cat.id);
  }

  previewMerge(): void {
    const src = this.mergeSourceId();
    const tgt = this.mergeTargetId();
    if (!src || !tgt || src === tgt) return;
    this.pi.governance.openMutationPreview('MERGE', this.pi.classifications(), src, tgt);
  }

  confirmPendingMutation(): void {
    const p = this.pi.governance.pendingPreview();
    if (!p) return;
    if (p.operation === 'ARCHIVE' && p.sourceCategoryId) this.pi.governance.archiveCategory(p.sourceCategoryId);
    if (p.operation === 'MERGE' && p.sourceCategoryId && p.targetCategoryId) {
      this.pi.governance.mergeCategories(p.sourceCategoryId, p.targetCategoryId);
    }
  }
}
