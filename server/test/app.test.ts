import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { openDb, closeDb, type Db } from '../src/db.js';
import { initEncryptionKey } from '../src/crypto.js';
import { createApp } from '../src/app.js';
import type { LifeConfig } from '../src/config.js';

const config: LifeConfig = {
  port: 0,
  host: '127.0.0.1',
  dbPath: ':memory:',
  clientDist: '/tmp/life-no-client',
  encryptionKey: undefined,
  sessionDays: 30,
  secureCookies: false,
  allowedOrigins: ['http://localhost:5174'],
  trustProxy: false,
  timezone: 'Europe/Rome',
  summaryHour: 7,
  summaryMinute: 0,
  schedulerEnabled: false,
  nodeEnv: 'test',
};

let db: Db;
let server: Server;
let base: string;
let cookie = '';

async function request(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (cookie) headers.set('Cookie', cookie);
  return fetch(`${base}${path}`, { ...init, headers });
}

async function json<T>(response: Response): Promise<T> {
  return response.json() as Promise<T>;
}

beforeEach(async () => {
  db = openDb({ dbPath: ':memory:' });
  initEncryptionKey(':memory:');
  const app = createApp(db, config);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', () => resolve()));
  const address = server.address() as AddressInfo;
  base = `http://127.0.0.1:${address.port}`;
  cookie = '';
});

afterEach(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
  closeDb();
});

async function setup() {
  const response = await request('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify({ email: 'me@example.com', password: 'password123' }),
  });
  expect(response.status).toBe(201);
  cookie = response.headers.get('set-cookie')?.split(';')[0] ?? '';
  expect(cookie).toContain('life_session=');
}

describe('life app', () => {
  it('exposes the running version', async () => {
    const health = await json<{ status: string; version: string }>(await request('/api/health'));
    expect(health.status).toBe('ok');
    expect(health.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('creates the only account and requires authentication', async () => {
    const status = await request('/api/auth/status');
    expect(await json(status)).toMatchObject({ configured: false, authenticated: false });

    await setup();

    const second = await request('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ email: 'other@example.com', password: 'password123' }),
    });
    expect(second.status).toBe(409);

    const dashboard = await json<{ calendar: { configured: boolean }; timezone: string }>(
      await request('/api/dashboard'),
    );
    expect(dashboard.calendar.configured).toBe(false);
    expect(dashboard.timezone).toBe('Europe/Rome');

    const calendar = await json<{ configured: boolean }>(await request('/api/calendar'));
    expect(calendar.configured).toBe(false);
  });

  it('creates, edits, toggles and deletes a task', async () => {
    await setup();

    const created = await request('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Prepare the briefing',
        dueAt: '2026-12-03T09:30',
        priority: 'high',
        project: 'Life',
      }),
    });
    expect(created.status).toBe(201);
    const { task } = await json<{ task: { id: number; dueAt: string; status: string } }>(created);
    expect(task.status).toBe('open');
    expect(task.dueAt).toContain('T08:30:00.000Z');

    const edited = await request(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: 'Updated briefing' }),
    });
    expect(edited.status).toBe(200);
    const editedTask = await json<{ task: { title: string; dueAt: string } }>(edited);
    expect(editedTask.task.title).toBe('Updated briefing');
    expect(editedTask.task.dueAt).toBe(task.dueAt);

    const toggled = await request(`/api/tasks/${task.id}/toggle`, { method: 'POST' });
    const toggledTask = await json<{ task: { status: string } }>(toggled);
    expect(toggledTask.task.status).toBe('done');

    const removed = await request(`/api/tasks/${task.id}`, { method: 'DELETE' });
    expect(removed.status).toBe(204);
  });

  it('protects settings secrets and supports notes and links', async () => {
    await setup();

    const gmail = await request('/api/settings/gmail', {
      method: 'PUT',
      body: JSON.stringify({
        email: 'me@gmail.com',
        appPassword: 'abcd efgh ijkl mnop',
      }),
    });
    expect(gmail.status).toBe(200);

    const calendarUrl = 'https://calendar.google.com/calendar/ical/secret/basic.ics';
    const calendar = await request('/api/settings/calendar', {
      method: 'PUT',
      body: JSON.stringify({ icsUrl: calendarUrl }),
    });
    expect(calendar.status).toBe(200);

    const settings = await json<{
      gmail: { configured: boolean; email: string };
      calendar: { configured: boolean };
      timezone: string;
      summaryTime: string;
    }>(await request('/api/settings'));
    expect(settings.gmail).toMatchObject({ configured: true, email: 'me@gmail.com' });
    expect(settings.gmail).not.toHaveProperty('archiveTo');
    expect(settings.timezone).toBe('Europe/Rome');
    expect(settings.summaryTime).toBe('07:00');
    expect(settings.calendar.configured).toBe(true);
    expect(JSON.stringify(settings)).not.toContain('abcd');
    expect(JSON.stringify(settings)).not.toContain(calendarUrl);

    const note = await request('/api/notes', {
      method: 'POST',
      body: JSON.stringify({ body: 'A note' }),
    });
    expect(note.status).toBe(201);

    const link = await request('/api/links', {
      method: 'POST',
      body: JSON.stringify({ label: 'GitHub', url: 'https://github.com' }),
    });
    expect(link.status).toBe(201);

    const badLink = await request('/api/links', {
      method: 'POST',
      body: JSON.stringify({ label: 'Male', url: 'javascript:alert(1)' }),
    });
    expect(badLink.status).toBe(400);

    const dashboard = await json<{ notes: unknown[]; links: unknown[]; email: { configured: boolean } }>(
      await request('/api/dashboard'),
    );
    expect(dashboard.notes).toHaveLength(1);
    expect(dashboard.links).toHaveLength(1);
    expect(dashboard.email.configured).toBe(true);
  });

  it('logs out and logs back in', async () => {
    await setup();

    const logout = await request('/api/auth/logout', { method: 'POST' });
    expect(logout.status).toBe(204);
    cookie = '';

    const denied = await request('/api/dashboard');
    expect(denied.status).toBe(401);

    const login = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'me@example.com', password: 'password123' }),
    });
    expect(login.status).toBe(200);
    cookie = login.headers.get('set-cookie')?.split(';')[0] ?? '';

    const allowed = await request('/api/dashboard');
    expect(allowed.status).toBe(200);
  });
});
