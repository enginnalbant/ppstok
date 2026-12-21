export interface JobShipment {
  id: string;
  ownerId?: string;
  title?: string;
  createdAt?: string;
  date?: string;
  status?: string;
  carrier?: string;
  trackingNo?: string;
  cariId?: string;
  cariName?: string;
  notes?: string;
  [key: string]: any;
}

export interface Sablon {
  id: string;
  ownerId?: string;
  name?: string;
  title: string;
  category: string;
  translations: { id: string; language: string; content: string }[];
  content?: string;
  body?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface NoteNotebook {
  id: string;
  ownerId?: string;
  name: string;
  color?: string;
  icon?: string;
  [key: string]: any;
}

export interface PlanningNote {
  id: string;
  ownerId?: string;
  notebookId?: string;
  title: string;
  content?: string;
  date?: string;
  updatedAt?: string;
  pinned?: boolean;
  tags?: string[];
  [key: string]: any;
}

export interface PlanningTodo {
  id: string;
  ownerId?: string;
  title: string;
  checked?: boolean;
  completed?: boolean;
  priority?: string;
  category?: string;
  dueDate?: string;
  notes?: string;
  [key: string]: any;
}

export interface CalendarEvent {
  id: string;
  ownerId?: string;
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  category?: string;
  notes?: string;
  [key: string]: any;
}

export interface PlanningReminder {
  id: string;
  ownerId?: string;
  title: string;
  date: string;
  time?: string;
  status?: 'Active' | 'Completed' | string;
  priority?: string;
  notes?: string;
  [key: string]: any;
}

export interface Bookmark {
  id: string;
  ownerId?: string;
  title: string;
  url: string;
  category?: string;
  notes?: string;
  [key: string]: any;
}
