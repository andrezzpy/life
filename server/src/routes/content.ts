import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db.js';

const noteSchema = z.object({
  body: z.string().trim().min(1, 'Note cannot be empty').max(2000),
});

const linkSchema = z.object({
  label: z.string().trim().min(1, 'Name is required').max(80),
  url: z.string().trim().max(2000).refine(value => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Enter a valid http or https URL'),
});

function idFrom(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function createNotesRouter(db: Db): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const notes = db.prepare('SELECT * FROM notes ORDER BY id DESC').all();
    res.json({ notes });
  });

  router.post('/', (req, res) => {
    const parsed = noteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Invalid data' } });
      return;
    }
    const result = db.prepare('INSERT INTO notes (body) VALUES (?)').run(parsed.data.body);
    const note = db.prepare('SELECT * FROM notes WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ note });
  });

  router.patch('/:id', (req, res) => {
    const id = idFrom(req.params.id);
    if (!id) {
      res.status(400).json({ error: { message: 'Invalid ID' } });
      return;
    }
    const parsed = noteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Invalid data' } });
      return;
    }
    const result = db.prepare(
      "UPDATE notes SET body = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(parsed.data.body, id);
    if (result.changes === 0) {
      res.status(404).json({ error: { message: 'Note not found' } });
      return;
    }
    res.json({ note: db.prepare('SELECT * FROM notes WHERE id = ?').get(id) });
  });

  router.delete('/:id', (req, res) => {
    const id = idFrom(req.params.id);
    if (!id) {
      res.status(400).json({ error: { message: 'Invalid ID' } });
      return;
    }
    const result = db.prepare('DELETE FROM notes WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: { message: 'Note not found' } });
      return;
    }
    res.status(204).end();
  });

  return router;
}

export function createLinksRouter(db: Db): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const links = db.prepare('SELECT * FROM links ORDER BY id DESC').all();
    res.json({ links });
  });

  router.post('/', (req, res) => {
    const parsed = linkSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Invalid data' } });
      return;
    }
    const result = db.prepare(
      'INSERT INTO links (label, url) VALUES (?, ?)',
    ).run(parsed.data.label, parsed.data.url);
    const link = db.prepare('SELECT * FROM links WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ link });
  });

  router.patch('/:id', (req, res) => {
    const id = idFrom(req.params.id);
    if (!id) {
      res.status(400).json({ error: { message: 'Invalid ID' } });
      return;
    }
    const parsed = linkSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Invalid data' } });
      return;
    }
    const result = db.prepare(
      'UPDATE links SET label = ?, url = ? WHERE id = ?',
    ).run(parsed.data.label, parsed.data.url, id);
    if (result.changes === 0) {
      res.status(404).json({ error: { message: 'Link not found' } });
      return;
    }
    res.json({ link: db.prepare('SELECT * FROM links WHERE id = ?').get(id) });
  });

  router.delete('/:id', (req, res) => {
    const id = idFrom(req.params.id);
    if (!id) {
      res.status(400).json({ error: { message: 'Invalid ID' } });
      return;
    }
    const result = db.prepare('DELETE FROM links WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: { message: 'Link not found' } });
      return;
    }
    res.status(204).end();
  });

  return router;
}
