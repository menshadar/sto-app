import { readFile } from 'node:fs/promises';
import { pool } from '../config/db.js';

const reset = process.argv.includes('--reset');
const schema = await readFile(new URL('../../sql/schema.sql', import.meta.url), 'utf8');

try {
  if (reset) {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    console.log('Схему public очищено.');
  }
  await pool.query(schema);
  console.log('Схему бази даних створено.');
} finally {
  await pool.end();
}
