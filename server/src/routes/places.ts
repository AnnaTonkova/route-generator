import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';

export const placesRouter = Router();

placesRouter.get('/', async (req, res) => {
  const types = typeof req.query.types === 'string' ? req.query.types.split(',').filter(Boolean) : [];
  const limit = Math.min(Number(req.query.limit ?? 200), 1000);
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const params: any[] = [];
  const where: string[] = [];

  if (types.length) {
    params.push(types);
    where.push(`type = ANY($${params.length})`);
  }
  if (q) {
    params.push(`%${q}%`);
    where.push(`name ILIKE $${params.length}`);
  }

  params.push(limit);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const sql = `SELECT id, name, type, lat, lon FROM places ${whereSql} ORDER BY id DESC LIMIT $${params.length}`;
  const rows = await pool.query(sql, params);
  res.json(rows.rows);
});

const placeSchema = z.object({
  name: z.string().min(1),
  type: z.string().min(1),
  lat: z.number(),
  lon: z.number(),
});

placesRouter.post('/', async (req, res) => {
  const parsed = placeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const { name, type, lat, lon } = parsed.data;
  const r = await pool.query(
    'INSERT INTO places(name, type, lat, lon) VALUES ($1,$2,$3,$4) RETURNING id, name, type, lat, lon',
    [name, type, lat, lon]
  );
  res.status(201).json(r.rows[0]);
});
