import { Injectable, computed, inject, signal } from '@angular/core';
import { AppStoreService, ResponseTemplate } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';

export interface TemplateCategoryGroup {
  category: string;
  templates: ResponseTemplate[];
}

@Injectable({ providedIn: 'root' })
export class TemplatesService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);

  readonly responseTemplates = this.store.responseTemplates;

  readonly editingTemplateId = signal<string | null>(null);
  readonly editingTemplateData = signal<{ title: string; category: string }>({ title: '', category: '' });
  readonly editingTranslationId = signal<string | null>(null);
  readonly editingTranslationData = signal<{ language: string; content: string }>({ language: '', content: '' });
  readonly newTranslationForTemplateId = signal<string | null>(null);
  readonly newTranslationData = signal<{ language: string; content: string }>({ language: 'EN', content: '' });
  readonly copiedTranslationId = signal<string | null>(null);

  readonly searchTemplateQuery = signal<string>('');
  readonly newTemplateTitle = signal<string>('');
  readonly newTemplateCategory = signal<string>('Tedarikçi');
  readonly newTemplateContent = signal<string>('');
  readonly isAddTemplateModalOpen = signal<boolean>(false);

  readonly groupedTemplates = computed<TemplateCategoryGroup[]>(() => {
    const query = this.searchTemplateQuery().toLowerCase();
    const templates = this.responseTemplates().filter(temp => {
      if (!query) return true;
      return (
        temp.title.toLowerCase().includes(query) ||
        temp.category.toLowerCase().includes(query) ||
        temp.translations.some(tr => tr.content.toLowerCase().includes(query))
      );
    });

    const categoryMap = new Map<string, ResponseTemplate[]>();
    for (const temp of templates) {
      const list = categoryMap.get(temp.category);
      if (list) list.push(temp);
      else categoryMap.set(temp.category, [temp]);
    }

    const groups: TemplateCategoryGroup[] = [];
    for (const [category, temps] of categoryMap.entries()) {
      temps.sort((a, b) => a.title.localeCompare(b.title));
      groups.push({ category, templates: temps });
    }
    groups.sort((a, b) => a.category.localeCompare(b.category));
    return groups;
  });

  async addCustomTemplate(title: string, category: string, content: string): Promise<void> {
    if (!title.trim() || !content.trim()) {
      alert('Lütfen şablon başlığı ve içeriğini doldurun.');
      return;
    }
    const newTemplate: ResponseTemplate = {
      id: 'sb_' + Date.now(),
      title: title.trim(),
      category: category.trim() || 'Genel',
      translations: [
        { id: 'tr_' + Date.now(), language: 'TR', content: content.trim() }
      ]
    };
    await this.store.db.saveSablon(newTemplate);
  }

  startEditTemplate(id: string, title: string, category: string): void {
    this.editingTemplateId.set(id);
    this.editingTemplateData.set({ title, category });
  }

  async saveEditTemplate(id: string): Promise<void> {
    const data = this.editingTemplateData();
    if (!data.title.trim()) {
      alert('Lütfen şablon başlığını doldurun.');
      return;
    }
    const t = this.responseTemplates().find(item => item.id === id);
    if (t) {
      await this.store.db.saveSablon({
        ...t,
        title: data.title.trim(),
        category: data.category.trim() || 'Genel'
      });
    }
    this.editingTemplateId.set(null);
  }

  cancelEditTemplate(): void {
    this.editingTemplateId.set(null);
  }

  startAddTranslation(templateId: string): void {
    this.newTranslationForTemplateId.set(templateId);
    this.newTranslationData.set({ language: 'EN', content: '' });
  }

  async saveAddTranslation(templateId: string): Promise<void> {
    const data = this.newTranslationData();
    if (!data.language.trim() || !data.content.trim()) {
      alert('Lütfen dil ve içeriği doldurun.');
      return;
    }
    const t = this.responseTemplates().find(item => item.id === templateId);
    if (t) {
      const updated: ResponseTemplate = {
        ...t,
        translations: [
          ...t.translations,
          { id: 'trl_' + Date.now(), language: data.language.trim().toUpperCase(), content: data.content.trim() }
        ]
      };
      await this.store.db.saveSablon(updated);
    }
    this.newTranslationForTemplateId.set(null);
  }

  cancelAddTranslation(): void {
    this.newTranslationForTemplateId.set(null);
  }

  startEditTranslation(translationId: string, language: string, content: string): void {
    this.editingTranslationId.set(translationId);
    this.editingTranslationData.set({ language, content });
  }

  async saveEditTranslation(templateId: string, translationId: string): Promise<void> {
    const data = this.editingTranslationData();
    if (!data.language.trim() || !data.content.trim()) {
      alert('Lütfen dil ve içeriği doldurun.');
      return;
    }
    const t = this.responseTemplates().find(item => item.id === templateId);
    if (t) {
      const updated: ResponseTemplate = {
        ...t,
        translations: t.translations.map(tr =>
          tr.id === translationId
            ? { ...tr, language: data.language.trim().toUpperCase(), content: data.content.trim() }
            : tr
        )
      };
      await this.store.db.saveSablon(updated);
    }
    this.editingTranslationId.set(null);
  }

  cancelEditTranslation(): void {
    this.editingTranslationId.set(null);
  }

  deleteTranslation(templateId: string, translationId: string): void {
    this.ui.showConfirm('Çeviriyi Sil', 'Bu çeviriyi silmek istediğinize emin misiniz?', async () => {
      const t = this.responseTemplates().find(item => item.id === templateId);
      if (t) {
        await this.store.db.saveSablon({
          ...t,
          translations: t.translations.filter(tr => tr.id !== translationId)
        });
      }
    });
  }

  deleteCustomTemplate(id: string): void {
    this.ui.showConfirm('Şablonu Sil', 'Bu şablonu silmek istediğinize emin misiniz?', async () => {
      await this.store.db.deleteSablon(id);
    });
  }

  copyMessageTemplateToClipboard(text: string, trId?: string): void {
    if (trId) {
      this.copiedTranslationId.set(trId);
      setTimeout(() => {
        if (this.copiedTranslationId() === trId) this.copiedTranslationId.set(null);
      }, 2000);
    }
    navigator.clipboard.writeText(text).catch(err => {
      console.error('Kopyalama hatası:', err);
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    });
  }
}
