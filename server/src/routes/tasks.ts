import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db.js';
import {
  createTask,
  deleteTask,
  listTasks,
  toggleTask,
  updateTask,
} from '../tasks.js';

const prioritySchema = z.enum(['high', 'medium', 'low']);
const statusSchema = z.enum(['open', 'done']);

const taskBase = {
  title: z.string().trim().min(1, 'Il titolo è obbligatorio').max(200),
  notes: z.string().max(5000).nullable().optional(),
  dueAt: z.string().max(64).nullable().optional(),
  priority: prioritySchema.optional(),
  project: z.string().max(80).nullable().optional(),
  reminderMinutes: z.number().int().min(0).max(10_080).nullable().optional(),
};

const createSchema = z.object(taskBase);
const updateSchema = z.object({
  ...taskBase,
  title: taskBase.title.optional(),
  status: statusSchema.optional(),
}).partial();

function idFrom(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function createTasksRouter(db: Db): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ tasks: listTasks(db) });
  });

  router.post('/', (req, res) => {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Dati non validi' } });
      return;
    }
    res.status(201).json({ task: createTask(db, parsed.data) });
  });

  router.patch('/:id', (req, res) => {
    const id = idFrom(req.params.id);
    if (!id) {
      res.status(400).json({ error: { message: 'ID non valido' } });
      return;
    }
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Dati non validi' } });
      return;
    }
    const task = updateTask(db, id, parsed.data);
    if (!task) {
      res.status(404).json({ error: { message: 'Attività non trovata' } });
      return;
    }
    res.json({ task });
  });

  router.post('/:id/toggle', (req, res) => {
    const id = idFrom(req.params.id);
    if (!id) {
      res.status(400).json({ error: { message: 'ID non valido' } });
      return;
    }
    const task = toggleTask(db, id);
    if (!task) {
      res.status(404).json({ error: { message: 'Attività non trovata' } });
      return;
    }
    res.json({ task });
  });

  router.delete('/:id', (req, res) => {
    const id = idFrom(req.params.id);
    if (!id) {
      res.status(400).json({ error: { message: 'ID non valido' } });
      return;
    }
    if (!deleteTask(db, id)) {
      res.status(404).json({ error: { message: 'Attività non trovata' } });
      return;
    }
    res.status(204).end();
  });

  return router;
}
