import { EventModalComponent } from './planning/modals/event-modal.component';
import { NotebookModalComponent } from './planning/modals/notebook-modal.component';
import { NoteModalComponent } from './planning/modals/note-modal.component';
import { ReminderModalComponent } from './planning/modals/reminder-modal.component';
import { TodoModalComponent } from './planning/modals/todo-modal.component';

export {
  NotebookModalComponent,
  NoteModalComponent,
  TodoModalComponent,
  EventModalComponent,
  ReminderModalComponent
};

export const PLANNING_MODAL_COMPONENTS = [
  NotebookModalComponent,
  NoteModalComponent,
  TodoModalComponent,
  EventModalComponent,
  ReminderModalComponent
] as const;
