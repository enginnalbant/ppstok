import {
  CalendarEvent,
  NoteNotebook,
  PlanningNote,
  PlanningReminder,
  PlanningTodo
} from '../../../models';

export function createNotebookRecord(name: string, color: string): NoteNotebook {
  return { id: 'nb_' + Date.now(), name, color };
}

export function createNoteRecord(
  editingId: string | null,
  notebookId: string,
  title: string,
  content: string,
  date: string
): PlanningNote {
  return {
    id: editingId || 'n_' + Date.now(),
    notebookId: notebookId || 'nb_genel',
    title,
    content,
    date
  };
}

export function createTodoRecord(
  title: string,
  priority: PlanningTodo['priority'],
  category: string,
  date: string
): PlanningTodo {
  return { id: 't_' + Date.now(), title, checked: false, priority, category, date };
}

export function createCalendarEventRecord(
  title: string,
  date: string,
  startTime: string,
  endTime: string,
  notes: string,
  category: CalendarEvent['category']
): CalendarEvent {
  return {
    id: 'e_' + Date.now(),
    title,
    date,
    startTime: startTime || undefined,
    endTime: endTime || undefined,
    notes: notes.trim() || undefined,
    category
  };
}

export function createReminderRecord(
  title: string,
  date: string,
  time: string,
  notes: string
): PlanningReminder {
  return {
    id: 'r_' + Date.now(),
    title,
    date,
    time: time || undefined,
    notes: notes.trim() || undefined,
    status: 'Active'
  };
}
