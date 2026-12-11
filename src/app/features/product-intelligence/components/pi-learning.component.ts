import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { PiTerminologyRule } from '../../../models';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';

@Component({
  selector: 'app-pi-learning',
  standalone: true,
  imports: [],
  templateUrl: './pi-learning.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiLearningComponent {
  readonly pi = inject(ProductIntelligenceService);

  readonly newAlias = signal<string>('');
  readonly newCanonical = signal<string>('');
  readonly newType = signal<PiTerminologyRule['semanticType']>('SUBTYPE');
  readonly newFamily = signal<string>('Fasteners');
  readonly newLang = signal<PiTerminologyRule['language']>('tr');

  saveTerm(): void {
    if (!this.newAlias().trim() || !this.newCanonical().trim()) return;
    this.pi.addVerifiedTerminology(this.newAlias(), this.newCanonical(), this.newType(), this.newFamily(), this.newLang());
    this.newAlias.set('');
    this.newCanonical.set('');
  }
}
