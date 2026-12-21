import { Injectable, computed, inject, signal } from '@angular/core';
import type { AtomicWriteOperation } from '../../../core/database/firestore-helpers';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { CalendarEvent, PlanningReminder, PlanningTodo } from '../../../models';
import {
  createCalendarEventRecord,
  createNotebookRecord,
  createNoteRecord,
  createReminderRecord,
  createTodoRecord
} from '../logic/planning-records.utils';

export type IslerimSubTab = 'dashboard' | 'planlama' | 'sablonlar' | 'sevkiyatlar';

@Injectable({ providedIn: 'root' })
export class PlanningWorkspaceService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);

  readonly islerimSubTab = signal<IslerimSubTab>('dashboard');
  readonly notebooks = this.store.notebooks;
  readonly notes = this.store.notes;
  readonly todos = this.store.todos;
  readonly events = this.store.events;
  readonly reminders = this.store.reminders;

  readonly selectedNotebookId = signal<string>('nb_genel');
  readonly selectedNoteId = signal<string | null>(null);
  readonly editingNoteId = signal<string | null>(null);

  readonly isNoteModalOpen = signal<boolean>(false);
  readonly noteFormTitle = signal<string>('');
  readonly noteFormContent = signal<string>('');
  readonly noteFormNotebookId = signal<string>('nb_genel');

  readonly isNotebookModalOpen = signal<boolean>(false);
  readonly notebookFormName = signal<string>('');
  readonly notebookFormColor = signal<string>('#3b82f6');

  readonly isTodoModalOpen = signal<boolean>(false);
  readonly todoFormTitle = signal<string>('');
  readonly todoFormPriority = signal<PlanningTodo['priority']>('Normal');
  readonly todoFormCategory = signal<string>('Genel');

  readonly isEventModalOpen = signal<boolean>(false);
  readonly eventFormTitle = signal<string>('');
  readonly eventFormDate = signal<string>(new Date().toISOString().split('T')[0]);
  readonly eventFormStartTime = signal<string>('');
  readonly eventFormEndTime = signal<string>('');
  readonly eventFormNotes = signal<string>('');
  readonly eventFormCategory = signal<CalendarEvent['category']>('Toplantı');

  readonly isReminderModalOpen = signal<boolean>(false);
  readonly reminderFormTitle = signal<string>('');
  readonly reminderFormDate = signal<string>(new Date().toISOString().split('T')[0]);
  readonly reminderFormTime = signal<string>('');
  readonly reminderFormNotes = signal<string>('');

  readonly selectedNotebookNotes = computed(() => {
    const nbId = this.selectedNotebookId();
    const allNotes = this.notes();
    return !nbId || nbId === 'ALL' ? allNotes : allNotes.filter(n => n.notebookId === nbId);
  });

  readonly selectedNote = computed(() => {
    const id = this.selectedNoteId();
    return id ? this.notes().find(n => n.id === id) || null : null;
  });

  readonly pendingTodosCount = computed(() => this.todos().filter(t => !t.checked).length);

  openNewNotebookModal(): void {
    this.notebookFormName.set('');
    this.notebookFormColor.set('#3b82f6');
    this.isNotebookModalOpen.set(true);
  }

  async saveNotebook(): Promise<void> {
    const name = this.notebookFormName().trim();
    if (!name) { alert('Lütfen klasör adı girin.'); return; }
    await this.store.db.saveNotebook(createNotebookRecord(name, this.notebookFormColor()));
    this.isNotebookModalOpen.set(false);
  }

  deleteNotebook(id: string): void {
    this.ui.showConfirm(
      'Klasörü Sil',
      'Bu klasörü ve içindeki tüm notları silmek istediğinize emin misiniz?',
      async () => {
        const childNotes = this.notes().filter(n => n.notebookId === id);
        const ops: AtomicWriteOperation[] = [
          ...childNotes.map(n => ({ colName: 'notes' as const, id: n.id, data: {}, mode: 'delete' as const })),
          { colName: 'notebooks', id, data: {}, mode: 'delete' }
        ];
        await this.store.db.commitAtomic(ops);
        if (this.selectedNotebookId() === id) this.selectedNotebookId.set('ALL');
        this.selectedNoteId.set(null);
      }
    );
  }

  openNewNoteModal(): void {
    this.editingNoteId.set(null);
    this.noteFormTitle.set('');
    this.noteFormContent.set('');
    const currentNb = this.selectedNotebookId();
    const defaultNb = currentNb && currentNb !== 'ALL' ? currentNb : (this.notebooks()[0]?.id || 'nb_genel');
    this.noteFormNotebookId.set(defaultNb);
    this.isNoteModalOpen.set(true);
  }

  async saveNote(): Promise<void> {
    const title = this.noteFormTitle().trim();
    const content = this.noteFormContent().trim();
    if (!title) { alert('Lütfen başlık girin.'); return; }
    const note = createNoteRecord(this.editingNoteId(), this.noteFormNotebookId(), title, content, this.ui.todayIsoDate);
    await this.store.db.saveNote(note);
    this.isNoteModalOpen.set(false);
    this.editingNoteId.set(null);
    this.selectedNoteId.set(note.id);
  }

  editSelectedNote(): void {
    const note = this.notes().find(x => x.id === this.selectedNoteId());
    if (!note) return;
    this.editingNoteId.set(note.id);
    this.noteFormTitle.set(note.title);
    this.noteFormContent.set(note.content);
    this.noteFormNotebookId.set(note.notebookId);
    this.isNoteModalOpen.set(true);
  }

  deleteNote(id: string): void {
    this.ui.showConfirm('Notu Sil', 'Bu notu silmek istediğinize emin misiniz?', async () => {
      await this.store.db.deleteNote(id);
      if (this.selectedNoteId() === id) this.selectedNoteId.set(null);
    });
  }

  openNewTodoModal(): void {
    this.todoFormTitle.set('');
    this.todoFormPriority.set('Normal');
    this.todoFormCategory.set('Genel');
    this.isTodoModalOpen.set(true);
  }

  async saveTodo(): Promise<void> {
    const title = this.todoFormTitle().trim();
    if (!title) { alert('Lütfen yapılacak iş tanımı girin.'); return; }
    const todo = createTodoRecord(title, this.todoFormPriority(), this.todoFormCategory(), this.ui.todayIsoDate);
    await this.store.db.saveTodo(todo);
    this.isTodoModalOpen.set(false);
  }

  async toggleTodo(todo: PlanningTodo): Promise<void> {
    await this.store.db.saveTodo({ ...todo, checked: !todo.checked });
  }

  async deleteTodo(id: string): Promise<void> {
    await this.store.db.deleteTodo(id);
  }

  openNewEventModal(): void {
    this.eventFormTitle.set('');
    this.eventFormDate.set(this.ui.todayIsoDate);
    this.eventFormStartTime.set('');
    this.eventFormEndTime.set('');
    this.eventFormNotes.set('');
    this.eventFormCategory.set('Toplantı');
    this.isEventModalOpen.set(true);
  }

  async saveEvent(): Promise<void> {
    const title = this.eventFormTitle().trim();
    if (!title) { alert('Lütfen etkinlik başlığı girin.'); return; }
    const event = createCalendarEventRecord(
      title, this.eventFormDate(), this.eventFormStartTime(),
      this.eventFormEndTime(), this.eventFormNotes(), this.eventFormCategory()
    );
    await this.store.db.saveEvent(event);
    this.isEventModalOpen.set(false);
  }

  deleteEvent(id: string): void {
    this.ui.showConfirm('Etkinliği Sil', 'Bu etkinliği silmek istediğinize emin misiniz?', async () => {
      await this.store.db.deleteEvent(id);
    });
  }

  openNewReminderModal(): void {
    this.reminderFormTitle.set('');
    this.reminderFormDate.set(this.ui.todayIsoDate);
    this.reminderFormTime.set('');
    this.reminderFormNotes.set('');
    this.isReminderModalOpen.set(true);
  }

  async saveReminder(): Promise<void> {
    const title = this.reminderFormTitle().trim();
    if (!title) { alert('Lütfen hatırlatıcı başlığı girin.'); return; }
    const reminder = createReminderRecord(title, this.reminderFormDate(), this.reminderFormTime(), this.reminderFormNotes());
    await this.store.db.saveReminder(reminder);
    this.isReminderModalOpen.set(false);
    alert('Hatırlatıcı başarıyla eklendi! Kurulan tarih: ' + reminder.date + ' ' + (reminder.time || ''));
  }

  async toggleReminderStatus(reminder: PlanningReminder): Promise<void> {
    const status = reminder.status === 'Active' ? 'Completed' : 'Active';
    await this.store.db.saveReminder({ ...reminder, status });
  }

  async deleteReminder(id: string): Promise<void> {
    await this.store.db.deleteReminder(id);
  }
}
