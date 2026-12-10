import { AppError } from '../utils/errors.js';

const DB_HINTS = {
  '42P01': 'Таблиці в базі даних не створено. У папці backend виконайте: npm run db:reset, потім npm run db:seed',
  '28P01': 'Невірний пароль до PostgreSQL. Перевірте DATABASE_URL у файлі backend/.env',
  '28000': 'PostgreSQL відмовив у доступі. Перевірте ім’я користувача й пароль у DATABASE_URL (backend/.env)',
  '3D000': 'Базу даних не знайдено. Створіть у PostgreSQL базу з назвою sto (або змініть назву в DATABASE_URL)',
  ECONNREFUSED: 'Не вдається підключитися до PostgreSQL. Перевірте, що сервер PostgreSQL запущений і порт у DATABASE_URL вірний (зазвичай 5432)',
  ENOTFOUND: 'Невірна адреса сервера бази даних у DATABASE_URL (backend/.env)',
};
/** Пояснення типових проблем із БД для консолі розробника */
export const dbHint = (err) => DB_HINTS[err?.code] ?? (err?.errors && DB_HINTS[err.errors[0]?.code]);

export const notFoundHandler = (req, res) =>
  res.status(404).json({ error: 'Маршрут не знайдено', code: 'NOT_FOUND' });

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
  }
  if (err.code === '23P01') { // exclusion_violation — гонка при бронюванні
    return res.status(409).json({ error: 'Обраний час уже зайнятий. Оберіть інший слот.', code: 'SLOT_TAKEN' });
  }
  if (err.code === '23503') {
    return res.status(400).json({ error: 'Некоректне посилання на пов’язаний запис', code: 'BAD_REFERENCE' });
  }
  if (err.code === '23505') {
    return res.status(409).json({ error: 'Такий запис уже існує', code: 'DUPLICATE' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Некоректний JSON', code: 'BAD_JSON' });
  }
  console.error(err); // технічні подробиці — лише в консолі сервера
  res.status(500).json({ error: 'Сталася помилка на сервері. Спробуйте пізніше.', code: 'INTERNAL' });
}
