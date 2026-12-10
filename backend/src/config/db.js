import pg from 'pg';
import { env } from './env.js';

// timestamp (без часового поясу) -> 'YYYY-MM-DDTHH:MM:SS'; date -> 'YYYY-MM-DD'; numeric -> number
pg.types.setTypeParser(1114, (v) => v.replace(' ', 'T'));
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, (v) => parseFloat(v));

export const pool = new pg.Pool({ connectionString: env.databaseUrl });

/** Виконує fn у межах транзакції; при помилці — ROLLBACK. */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
