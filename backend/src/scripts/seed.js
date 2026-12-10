/**
 * Демо-дані для показу всіх панелей: записи (майбутні, скасований, гостьовий),
 * замовлення в усіх статусах, запити на запчастини (очікують / підтверджені / відхилені).
 * Дати рахуються від поточного дня, тому дані завжди «свіжі». Запускати після `npm run db:reset`.
 */
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { pool } from '../config/db.js';
import { addDays, nowLocal } from '../utils/time.js';
import { toHHMM, toMinutes } from '../utils/slots.js';

const PASSWORD = 'Passw0rd123';
const today = nowLocal(env.timezone).date;
const q = (text, params) => pool.query(text, params);

const SPECIALIZATIONS = ['Двигун', 'Діагностика', 'Ходова', 'Гальмівна система', 'Електрика', 'Технічне обслуговування'];

// [email, ім'я, телефон, роль, спеціалізації]
const USERS = [
  ['admin@sto.local', 'Олена Адміненко', '+380501110001', 'administrator', []],
  ['mechanic1@sto.local', 'Іван Петренко', '+380501110011', 'mechanic', ['Двигун', 'Діагностика']],
  ['mechanic2@sto.local', 'Олександр Коваль', '+380501110012', 'mechanic', ['Ходова', 'Гальмівна система']],
  ['mechanic3@sto.local', 'Андрій Мельник', '+380501110013', 'mechanic', ['Електрика', 'Діагностика']],
  ['mechanic4@sto.local', 'Максим Бондар', '+380501110014', 'mechanic', ['Технічне обслуговування', 'Ходова']],
  ['warehouse@sto.local', 'Ірина Складська', '+380501110004', 'warehouse_manager', []],
  ['client@sto.local', 'Олег Коваленко', '+380671110021', 'client', []],
  ['client2@sto.local', 'Марія Шевченко', '+380671110022', 'client', []],
  ['client3@sto.local', 'Андрій Бойко', '+380671110023', 'client', []],
];

// [назва, опис, ціна, тривалість (хв), спеціалізація]
const SERVICES = [
  ['Заміна мастила (синтетика)', 'Заміна моторної оливи, масляного фільтра та перевірка за 21 пунктом.', 890, 45, 'Технічне обслуговування'],
  ['Ремонт гальмівної системи', 'Заміна передніх/задніх колодок, проточка дисків, перевірка гальмівної рідини.', 2490, 150, 'Гальмівна система'],
  ['Заміна рідини в КПП', 'Повна заміна трансмісійної рідини за допуском виробника.', 1850, 90, 'Технічне обслуговування'],
  ['Діагностика кондиціонера', 'Перевірка герметичності, заправка холодоагентом, заміна салонного фільтра.', 1200, 60, 'Електрика'],
  ['Розвал-сходження', 'Комп’ютерне налаштування кутів встановлення коліс за заводськими параметрами.', 1150, 60, 'Ходова'],
  ['Діагностика двигуна', 'Комп’ютерна діагностика, зчитування помилок та механічний огляд.', 950, 60, 'Діагностика'],
  ['Заміна ременя ГРМ', 'Заміна ременя та роликів ГРМ, перевірка помпи.', 4200, 180, 'Двигун'],
  ['Ремонт підвіски', 'Діагностика та заміна амортизаторів, сайлентблоків і опор.', 3600, 150, 'Ходова'],
  ['Діагностика та ремонт електрики', 'Пошук несправностей, заміна акумулятора, генератора, проводки.', 1500, 90, 'Електрика'],
];

// [назва, (не використовується), ціна, мінімальний залишок]. Залишки формуються з надходжень нижче
const PARTS = [
  ['Моторна олива 5W-30 (1 л)', 40, 500, 8],
  ['Масляний фільтр', 8, 200, 3],
  ['Гальмівні колодки (передні)', 24, 1200, 4],
  ['Свічка запалювання', 40, 150, 8],
  ['Ремінь ГРМ', 0, 2300, 2],
  ['Акумулятор 60Ah', 6, 3200, 2],
  ['Гальмівна рідина DOT4', 2, 250, 3],
  ['Амортизатор передній', 4, 1800, 2],
];

if ((await q('SELECT 1 FROM users LIMIT 1')).rowCount > 0) {
  console.log('База вже містить дані. Щоб заповнити її заново, виконайте: npm run db:reset, потім npm run db:seed');
  await pool.end();
  process.exit(0);
}

const hash = await bcrypt.hash(PASSWORD, 10);
const user = {}; const spec = {}; const service = {}; const part = {}; let bays = [];

async function addBooking({ client, svc, day, time, status = 'confirmed', car, plate, guest }) {
  const s = service[svc];
  const date = addDays(today, day);
  const startMin = toMinutes(time);
  const start = `${date} ${time}:00`;
  const end = `${date} ${toHHMM(startMin + s.duration)}:00`;
  const c = client ? user[client] : guest;
  let bayId = null;
  for (const b of bays) { // перший вільний пост
    const busy = await q(`SELECT 1 FROM bookings WHERE bay_id = $1 AND status <> 'cancelled'
                           AND tsrange(start_time, end_time) && tsrange($2::timestamp, $3::timestamp)`, [b, start, end]);
    if (busy.rowCount === 0) { bayId = b; break; }
  }
  if (!bayId) throw new Error(`Немає вільного поста для ${svc} ${start}`);
  const r = await q(
    `INSERT INTO bookings (client_id, service_id, bay_id, start_time, end_time, status, contact_name, contact_phone,
                           contact_email, car_model, license_plate)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
    [client ? c.id : null, s.id, bayId, start, end, status, c.name, c.phone, c.email, car, plate]);
  return { id: r.rows[0].id, start, svc };
}

async function addOrder(booking, { status, mechanic, complaints, work = '', paid = false }) {
  const closed = status === 'closed';
  const r = await q(
    `INSERT INTO orders (booking_id, mechanic_id, status, complaints, work_description, labor_price, payment_status, created_at, closed_at, invoice_issued_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9) RETURNING id`,
    [booking.id, mechanic ? user[mechanic].id : null, status, complaints, work, service[booking.svc].price,
      paid || closed ? 'paid' : 'unpaid', booking.start, closed ? booking.start : null]);
  await q('UPDATE bookings SET status = $2 WHERE id = $1', [booking.id, closed ? 'completed' : 'in_service']);
  return r.rows[0].id;
}

async function addRequest(orderId, mechanic, partName, quantity, status, comment = '', reason = null) {
  const p = part[partName];
  const r = await q(
    `INSERT INTO part_requests (order_id, part_id, mechanic_id, quantity, comment, status, reject_reason, processed_by, processed_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [orderId, p.id, user[mechanic].id, quantity, comment, status, reason,
      status === 'pending' ? null : user['warehouse@sto.local'].id, status === 'pending' ? null : new Date()]);
  if (status === 'approved') {
    await q('INSERT INTO order_parts (order_id, part_id, request_id, quantity, unit_price) VALUES ($1,$2,$3,$4,$5)',
      [orderId, p.id, r.rows[0].id, quantity, p.price]);
    await q('UPDATE parts SET quantity = quantity - $2 WHERE id = $1', [p.id, quantity]);
  }
}

try {
  await q('BEGIN');
  for (const n of SPECIALIZATIONS) spec[n] = (await q('INSERT INTO specializations (name) VALUES ($1) RETURNING id', [n])).rows[0].id;
  for (const [email, name, phone, role, specs] of USERS) {
    const r = await q('INSERT INTO users (email, password_hash, name, phone, role) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [email, hash, name, phone, role]);
    user[email] = { id: r.rows[0].id, name, phone, email };
    for (const sp of specs) await q('INSERT INTO mechanic_specializations (user_id, specialization_id) VALUES ($1,$2)', [r.rows[0].id, spec[sp]]);
  }
  for (const [name, description, price, duration, sp] of SERVICES) {
    const r = await q('INSERT INTO services (name, description, price, duration_min, specialization_id) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [name, description, price, duration, spec[sp]]);
    service[name] = { id: r.rows[0].id, price, duration };
  }
  for (const n of ['Пост 1', 'Пост 2', 'Пост 3']) bays.push((await q('INSERT INTO bays (name) VALUES ($1) RETURNING id', [n])).rows[0].id);
  for (const [name, , price, min] of PARTS) {
    part[name] = { id: (await q('INSERT INTO parts (name, quantity, price, min_quantity) VALUES ($1,0,$2,$3) RETURNING id', [name, price, min])).rows[0].id, price };
  }
  const wh = user['warehouse@sto.local'].id;
  const RECEIPTS = [ // [запчастина, кількість, постачальник, днів тому, година]
    ['Моторна олива 5W-30 (1 л)', 20, 'Autodoc Україна', 30, '10:15'], ['Гальмівні колодки (передні)', 10, 'Омега-Авто', 28, '11:40'],
    ['Масляний фільтр', 12, 'Autodoc Україна', 21, '09:50'], ['Моторна олива 5W-30 (1 л)', 10, 'Autodoc Україна', 14, '10:30'],
    ['Свічка запалювання', 24, 'Омега-Авто', 14, '14:05'], ['Акумулятор 60Ah', 6, 'АкуТрейд', 9, '12:20'],
    ['Амортизатор передній', 4, 'Омега-Авто', 5, '16:10'], ['Гальмівна рідина DOT4', 2, 'Autodoc Україна', 3, '10:00'],
  ];
  for (const [name, qty, supplier, ago, time] of RECEIPTS) { // залишок = сума надходжень − списане за запитами
    await q('INSERT INTO part_receipts (part_id, quantity, supplier, received_by, received_at) VALUES ($1,$2,$3,$4,$5)',
      [part[name].id, qty, supplier, wh, `${addDays(today, -ago)} ${time}:00`]);
    await q('UPDATE parts SET quantity = quantity + $2 WHERE id = $1', [part[name].id, qty]);
  }

  const C1 = 'client@sto.local'; const C2 = 'client2@sto.local'; const C3 = 'client3@sto.local';
  const camry = { car: 'Toyota Camry', plate: 'AA1234BB' };
  const octavia = { car: 'Skoda Octavia', plate: 'KA7777KA' };
  const golf = { car: 'Volkswagen Golf', plate: 'BC5050CE' };

  // ---- Історія (завершені замовлення) ----
  let b = await addBooking({ client: C1, svc: 'Заміна мастила (синтетика)', day: -21, time: '10:00', ...camry });
  let o = await addOrder(b, { status: 'closed', mechanic: 'mechanic4@sto.local', complaints: 'Планове ТО', work: 'Замінено моторну оливу 5W-30 (4 л) і масляний фільтр. Виконано огляд за 21 пунктом.' });
  await addRequest(o, 'mechanic4@sto.local', 'Моторна олива 5W-30 (1 л)', 4, 'approved');
  await addRequest(o, 'mechanic4@sto.local', 'Масляний фільтр', 1, 'approved');

  b = await addBooking({ client: C1, svc: 'Ремонт гальмівної системи', day: -10, time: '11:00', ...camry });
  o = await addOrder(b, { status: 'closed', mechanic: 'mechanic2@sto.local', complaints: 'Скрип при гальмуванні', work: 'Замінено передні гальмівні колодки, перевірено рівень гальмівної рідини.' });
  await addRequest(o, 'mechanic2@sto.local', 'Гальмівні колодки (передні)', 1, 'approved');

  b = await addBooking({ client: C3, svc: 'Діагностика двигуна', day: -5, time: '12:00', ...golf });
  o = await addOrder(b, { status: 'closed', mechanic: 'mechanic1@sto.local', complaints: 'Нестабільні оберти на холостому ходу', work: 'Проведено комп’ютерну діагностику, замінено свічки запалювання.' });
  await addRequest(o, 'mechanic1@sto.local', 'Свічка запалювання', 4, 'approved');

  b = await addBooking({ client: C2, svc: 'Розвал-сходження', day: -2, time: '09:00', ...octavia });
  await addOrder(b, { status: 'done', mechanic: 'mechanic4@sto.local', complaints: 'Автомобіль тягне вправо', work: 'Виконано регулювання розвалу-сходження. Очікує оплати.' });

  // ---- Активні замовлення (по одному на кожен статус) ----
  b = await addBooking({ client: C2, svc: 'Заміна мастила (синтетика)', day: -1, time: '14:00', ...octavia });
  o = await addOrder(b, { status: 'in_progress', mechanic: 'mechanic4@sto.local', complaints: 'Планове ТО', work: 'Злито стару оливу, виконується заміна фільтра.' });
  await addRequest(o, 'mechanic4@sto.local', 'Моторна олива 5W-30 (1 л)', 4, 'approved');
  await addRequest(o, 'mechanic4@sto.local', 'Масляний фільтр', 1, 'approved');

  b = await addBooking({ client: C1, svc: 'Ремонт підвіски', day: -1, time: '10:00', ...camry });
  o = await addOrder(b, { status: 'in_progress', mechanic: 'mechanic2@sto.local', complaints: 'Стукіт у передній підвісці на нерівностях' });
  await addRequest(o, 'mechanic2@sto.local', 'Амортизатор передній', 2, 'pending', 'Обидва передні амортизатори');

  b = await addBooking({ client: C3, svc: 'Ремонт гальмівної системи', day: 0, time: '09:00', ...golf });
  o = await addOrder(b, { status: 'diagnostics', mechanic: 'mechanic2@sto.local', complaints: 'Вібрація керма під час гальмування' });
  await addRequest(o, 'mechanic2@sto.local', 'Гальмівні колодки (передні)', 1, 'pending');
  await addRequest(o, 'mechanic2@sto.local', 'Гальмівна рідина DOT4', 3, 'pending', 'Повна заміна рідини');

  b = await addBooking({ client: C1, svc: 'Заміна ременя ГРМ', day: 0, time: '10:00', ...camry });
  o = await addOrder(b, { status: 'waiting_parts', mechanic: 'mechanic1@sto.local', complaints: 'Планова заміна ГРМ за пробігом' });
  await addRequest(o, 'mechanic1@sto.local', 'Ремінь ГРМ', 1, 'rejected', '', 'Немає на складі. Очікуємо поставку.');

  b = await addBooking({ client: C3, svc: 'Діагностика та ремонт електрики', day: 0, time: '12:30', ...golf });
  o = await addOrder(b, { status: 'in_progress', mechanic: 'mechanic3@sto.local', complaints: 'Не заряджається акумулятор' });
  await addRequest(o, 'mechanic3@sto.local', 'Акумулятор 60Ah', 1, 'approved');

  b = await addBooking({ client: C2, svc: 'Діагностика двигуна', day: 0, time: '14:00', ...octavia });
  await addOrder(b, { status: 'new', complaints: 'Горить індикатор Check Engine' });

  // ---- Записи без замовлення (адміністратор створить замовлення) ----
  await addBooking({ client: C1, svc: 'Заміна мастила (синтетика)', day: 1, time: '10:00', ...camry });
  await addBooking({ client: C2, svc: 'Діагностика двигуна', day: 1, time: '11:00', ...octavia });
  await addBooking({ client: C3, svc: 'Розвал-сходження', day: 2, time: '09:30', ...golf });
  await addBooking({ svc: 'Діагностика кондиціонера', day: 2, time: '12:00', car: 'Renault Megane', plate: 'AX2020AX',
    guest: { name: 'Петро Гостьовий', phone: '+380931112233', email: 'guest@example.com' } });
  await addBooking({ client: C1, svc: 'Ремонт гальмівної системи', day: 4, time: '10:00', ...camry });
  await addBooking({ client: C3, svc: 'Заміна мастила (синтетика)', day: 3, time: '10:00', status: 'cancelled', ...golf });
  await addBooking({ svc: 'Заміна рідини в КПП', day: 0, time: '15:30', car: 'Hyundai Tucson', plate: 'AA9090CC',
    guest: { name: 'Сергій Випадковий', phone: '+380991234567', email: null } });

  await q('COMMIT');
  console.log(`Демо-дані додано. Пароль усіх акаунтів: ${PASSWORD}`);
  console.log(USERS.map((u) => `  ${u[3].padEnd(18)} ${u[0].padEnd(24)} ${u[1]}${u[4].length ? ' — ' + u[4].join(', ') : ''}`).join('\n'));
} catch (e) {
  await q('ROLLBACK');
  throw e;
} finally {
  await pool.end();
}
