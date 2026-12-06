import type {
  AuthStatus,
  CalendarSnapshot,
  DashboardData,
  EmailSnapshot,
  Note,
  Priority,
  PublicSettings,
  QuickLink,
  SummaryDelivery,
  SummaryResponse,
  Task,
  TaskStatus,
  User,
  WeatherSnapshot,
} from './types';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers,
  });

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null && 'error' in payload
      ? String((payload as { error?: { message?: unknown } }).error?.message ?? 'Richiesta fallita')
      : `Richiesta fallita (${response.status})`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

function json(body: unknown): RequestInit {
  return { method: 'POST', body: JSON.stringify(body) };
}

export interface TaskInput {
  title: string;
  notes?: string | null;
  dueAt?: string | null;
  priority?: Priority;
  status?: TaskStatus;
  project?: string | null;
  reminderMinutes?: number | null;
}

export const api = {
  auth: {
    status: () => request<AuthStatus>('/api/auth/status'),
    setup: (email: string, password: string) =>
      request<{ user: User }>('/api/auth/setup', json({ email, password })),
    login: (email: string, password: string) =>
      request<{ user: User }>('/api/auth/login', json({ email, password })),
    logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<{ ok: true }>('/api/auth/password', json({ currentPassword, newPassword })),
  },
  dashboard: {
    get: () => request<DashboardData>('/api/dashboard'),
  },
  tasks: {
    list: () => request<{ tasks: Task[] }>('/api/tasks'),
    create: (input: TaskInput) => request<{ task: Task }>('/api/tasks', json(input)),
    update: (id: number, input: Partial<TaskInput>) =>
      request<{ task: Task }>(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
    toggle: (id: number) => request<{ task: Task }>(`/api/tasks/${id}/toggle`, { method: 'POST' }),
    remove: (id: number) => request<void>(`/api/tasks/${id}`, { method: 'DELETE' }),
  },
  notes: {
    list: () => request<{ notes: Note[] }>('/api/notes'),
    create: (body: string) => request<{ note: Note }>('/api/notes', json({ body })),
    update: (id: number, body: string) =>
      request<{ note: Note }>(`/api/notes/${id}`, { method: 'PATCH', body: JSON.stringify({ body }) }),
    remove: (id: number) => request<void>(`/api/notes/${id}`, { method: 'DELETE' }),
  },
  links: {
    list: () => request<{ links: QuickLink[] }>('/api/links'),
    create: (label: string, url: string) =>
      request<{ link: QuickLink }>('/api/links', json({ label, url })),
    remove: (id: number) => request<void>(`/api/links/${id}`, { method: 'DELETE' }),
  },
  settings: {
    get: () => request<PublicSettings>('/api/settings'),
    saveGmail: (input: { email: string; appPassword?: string; archiveTo?: string }) =>
      request<{ ok: true }>('/api/settings/gmail', { method: 'PUT', body: JSON.stringify(input) }),
    clearGmail: () => request<void>('/api/settings/gmail', { method: 'DELETE' }),
    saveTelegram: (input: { botToken?: string; chatId: string }) =>
      request<{ ok: true }>('/api/settings/telegram', { method: 'PUT', body: JSON.stringify(input) }),
    clearTelegram: () => request<void>('/api/settings/telegram', { method: 'DELETE' }),
    saveCalendar: (icsUrl: string) =>
      request<{ ok: true }>('/api/settings/calendar', { method: 'PUT', body: JSON.stringify({ icsUrl }) }),
    clearCalendar: () => request<void>('/api/settings/calendar', { method: 'DELETE' }),
    setReminderLead: (leadMinutes: number) =>
      request<{ ok: true; leadMinutes: number }>('/api/settings/reminder', {
        method: 'PUT',
        body: JSON.stringify({ leadMinutes }),
      }),
    setSummaryEnabled: (enabled: boolean) =>
      request<{ ok: true; enabled: boolean }>('/api/settings/summary', {
        method: 'PUT',
        body: JSON.stringify({ enabled }),
      }),
    testGmail: () => request<{ ok: true }>('/api/settings/test/gmail', { method: 'POST' }),
    testTelegram: () => request<{ ok: true }>('/api/settings/test/telegram', { method: 'POST' }),
  },
  email: {
    get: () => request<EmailSnapshot>('/api/email'),
    sync: () => request<EmailSnapshot>('/api/email/sync', { method: 'POST' }),
  },
  calendar: {
    get: () => request<CalendarSnapshot>('/api/calendar'),
    sync: () => request<CalendarSnapshot>('/api/calendar/sync', { method: 'POST' }),
  },
  weather: {
    get: () => request<{ configured: boolean; stale: boolean; weather: WeatherSnapshot | null }>('/api/weather'),
    setLocation: (latitude: number, longitude: number) =>
      request<{ ok: true; updatedAt: string }>('/api/weather/location', json({ latitude, longitude })),
    clearLocation: () => request<void>('/api/weather/location', { method: 'DELETE' }),
  },
  summary: {
    get: () => request<SummaryResponse>('/api/summary'),
    send: () => request<SummaryDelivery>('/api/summary/send', { method: 'POST' }),
  },
};
