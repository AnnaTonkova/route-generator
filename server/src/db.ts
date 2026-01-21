import pg from 'pg';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function healthcheckDb(): Promise<void> {
  const res = await pool.query('SELECT 1 as ok');
  if (!res.rows?.[0]?.ok) throw new Error('DB healthcheck failed');
}
