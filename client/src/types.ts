export type Priority = 'high' | 'medium' | 'low';
export type TaskStatus = 'open' | 'done';

export interface Task {
  id: number;
  title: string;
  notes: string | null;
  dueAt: string | null;
  priority: Priority;
  status: TaskStatus;
  project: string | null;
  reminderMinutes: number | null;
  preReminderSentAt: string | null;
  dueReminderSentAt: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  overdue: boolean;
  dueToday: boolean;
}

export interface Note {
  id: number;
  body: string;
  created_at: string;
  updated_at: string;
}

export interface QuickLink {
  id: number;
  label: string;
  url: string;
  created_at: string;
}

export interface EmailMessage {
  id: string;
  uid: number;
  messageId: string | null;
  fromName: string | null;
  fromEmail: string | null;
  subject: string;
  sentAt: string | null;
  seen: boolean;
  flagged: boolean;
  important: boolean;
  school: boolean;
  focus: boolean;
  labels: string[];
}

export interface EmailCounts {
  inboxUnseen: number;
  inboxTotal: number;
  importantUnseen: number;
  starredUnseen: number;
  schoolUnseen: number;
  focusUnseen: number;
}

export interface EmailSnapshot {
  configured: boolean;
  status: {
    lastSyncAt: string | null;
    lastError: string | null;
    counts: EmailCounts;
  };
  messages: EmailMessage[];
}

export interface CalendarEvent {
  id: string;
  uid: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  recurring: boolean;
  location: string | null;
  calendarName: string | null;
  url: string | null;
}

export interface CalendarSnapshot {
  configured: boolean;
  status: {
    lastSyncAt: string | null;
    lastError: string | null;
    eventCount: number;
  };
  events: CalendarEvent[];
}

export interface WeatherSnapshot {
  temperature: number;
  apparent: number;
  max: number;
  min: number;
  precipitation: number;
  code: number;
  label: string;
  updatedAt: string;
}

export interface SummaryStatus {
  enabled: boolean;
  lastSentDate: string | null;
  lastResult: string | null;
  nextAt: string;
  telegramConfigured: boolean;
  emailConfigured: boolean;
  timezone: string;
  scheduledTime: string;
}

export interface DashboardData {
  now: string;
  date: string;
  time: string;
  tasks: Task[];
  notes: Note[];
  links: QuickLink[];
  email: EmailSnapshot;
  calendar: CalendarSnapshot;
  weather: {
    configured: boolean;
    stale: boolean;
    updatedAt: string | null;
    data: WeatherSnapshot | null;
  };
  summary: SummaryStatus;
}

export interface PublicSettings {
  version: string;
  gmail: {
    configured: boolean;
    email: string | null;
    archiveTo: string | null;
  };
  telegram: {
    configured: boolean;
    chatId: string | null;
  };
  calendar: {
    configured: boolean;
    lastSyncAt: string | null;
    lastError: string | null;
    eventCount: number;
  };
  reminderLeadMinutes: number;
  summaryEnabled: boolean;
  location: {
    configured: boolean;
    updatedAt: string | null;
    fresh: boolean;
  };
}

export interface AuthStatus {
  configured: boolean;
  authenticated: boolean;
  email: string | null;
}

export interface User {
  id: number;
  email: string;
  createdAt: string;
}

export interface SummaryResponse {
  status: SummaryStatus;
  preview: string;
}

export interface SummaryDelivery {
  telegram: { configured: boolean; ok: boolean; error?: string };
  email: { configured: boolean; ok: boolean; error?: string };
  sentAt: string;
  content: string;
}
