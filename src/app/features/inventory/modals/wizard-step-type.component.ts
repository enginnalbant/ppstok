import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { WizardMovementChoice } from '../engines/stock-receipt-eval.utils';
import { StockMovementWizardService } from '../services/stock-movement-wizard.service';

interface MovementTypeOption {
  value: WizardMovementChoice;
  title: string;
  subtitle: string;
  rule: string;
  ruleIcon: string;
  icon: string;
  recommended?: boolean;
  disabled?: boolean;
  cardClass: string;
  activeCardClass: string;
  iconBoxClass: string;
  ruleClass: string;
}

const TYPE_OPTIONS: MovementTypeOption[] = [
  {
    value: 'Giriş',
    title: 'Stok Girişi',
    subtitle: 'Mal kabul, satın alma teslimatı veya üretim çıkışı girişi.',
    rule: 'Mevcut stok miktarını seçilen miktar kadar artırır.',
    ruleIcon: 'north_east',
    icon: 'south_west',
    recommended: true,
    cardClass: 'border-emerald-200 bg-emerald-50/60 hover:border-emerald-300',
    activeCardClass: 'border-2 border-emerald-500 bg-emerald-50/90 shadow-sm',
    iconBoxClass: 'border-emerald-200 bg-emerald-100/80 text-emerald-700',
    ruleClass: 'border-emerald-200 bg-emerald-100/50 text-emerald-900'
  },
  {
    value: 'Çıkış',
    title: 'Stok Çıkışı',
    subtitle: 'Üretim sarfı, sevkiyat veya dahili malzeme kullanımı.',
    rule: 'Stoktan düşer; yetersiz stokta engellenir.',
    ruleIcon: 'south_east',
    icon: 'north_east',
    cardClass: 'border-rose-200 bg-rose-50/55 hover:border-rose-300',
    activeCardClass: 'border-2 border-rose-500 bg-rose-50/90 shadow-sm',
    iconBoxClass: 'border-rose-200 bg-rose-100/80 text-rose-700',
    ruleClass: 'border-rose-200 bg-rose-100/50 text-rose-900'
  },
  {
    value: 'Düzeltme',
    title: 'Stok Düzeltme (Sayım)',
    subtitle: 'Fiziksel envanter sayımı veya stok mutabakat farkı.',
    rule: 'Otomatik fark hesabı',
    ruleIcon: 'exposure',
    icon: 'tune',
    cardClass: 'border-amber-200 bg-amber-50/55 hover:border-amber-300',
    activeCardClass: 'border-2 border-amber-500 bg-amber-50/90 shadow-sm',
    iconBoxClass: 'border-amber-200 bg-amber-100/80 text-amber-700',
    ruleClass: 'border-amber-200 bg-amber-100/50 text-amber-900'
  },
  {
    value: 'İade',
    title: 'İade',
    subtitle: 'Tedarikçi veya fason iadesi (Mevcut sistem kuralı).',
    rule: 'Stoktan düşülür',
    ruleIcon: 'undo',
    icon: 'undo',
    cardClass: 'border-sky-200 bg-sky-50/55 hover:border-sky-300',
    activeCardClass: 'border-2 border-sky-500 bg-sky-50/90 shadow-sm',
    iconBoxClass: 'border-sky-200 bg-sky-100/80 text-sky-700',
    ruleClass: 'border-sky-200 bg-sky-100/50 text-sky-900'
  },
  {
    value: 'Transfer',
    title: 'Depolar Arası Transfer',
    subtitle: 'Depo yönetimi aktifleştiğinde kullanıma açılacaktır.',
    rule: 'Depo Modülü Devre Dışı',
    ruleIcon: 'lock',
    icon: 'swap_horiz',
    disabled: true,
    cardClass: 'border-slate-200 bg-slate-100/80 opacity-75 cursor-not-allowed',
    activeCardClass: 'border-slate-200 bg-slate-100/80 opacity-75 cursor-not-allowed',
    iconBoxClass: 'border-slate-200 bg-slate-200/70 text-slate-500',
    ruleClass: 'border-slate-200 bg-slate-200/50 text-slate-600'
  }
];

@Component({
  selector: 'app-wizard-step-type',
  imports: [MatIconModule],
  templateUrl: './wizard-step-type.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WizardStepTypeComponent {
  readonly wizard = inject(StockMovementWizardService);
  readonly options = TYPE_OPTIONS;

  selectType(opt: MovementTypeOption): void {
    if (opt.disabled) return;
    this.wizard.setMovementType(opt.value);
  }
}
