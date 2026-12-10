import { app } from './app.js';
import { env } from './config/env.js';
import { pool } from './config/db.js';
import { dbHint } from './middleware/errorHandler.js';

async function checkDatabase() {
  try {
    await pool.query('SELECT 1 FROM services LIMIT 1');
    console.log('База даних: підключення успішне.');
  } catch (err) {
    console.error('\nПРОБЛЕМА З БАЗОЮ ДАНИХ:');
    console.error(dbHint(err) ?? err.message);
    console.error('(технічна причина:', err.code ?? err.message, ')\n');
  }
}

const server = app.listen(env.port, () => {
  console.log(`STO API: http://localhost:${env.port}/api/health`);
  checkDatabase();
});
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
