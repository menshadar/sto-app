/**
 * Наскрізний (end-to-end) тест основного бізнес-процесу СТО.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { pool } from '../src/config/db.js';
import { addDays, nowLocal, weekday } from '../src/utils/time.js';

let server; let base;
const tokens = {};
const ids = {};
const PASS = 'Passw0rd123';
const unique = `${Date.now()}`;

before(async () => {
  server = app.listen(0);
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => { server.close(); await pool.end(); });

async function call(method, path, { body, as, raw } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(as ? { Authorization: `Bearer ${tokens[as]}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const fresh = res.headers.get('x-new-token');
  if (as && fresh) tokens[as] = fresh;
  if (raw) return res;
  return { status: res.status, data: res.status === 204 ? null : await res.json() };
}
const login = async (key, email, password = PASS) => {
  const r = await call('POST', '/auth/login', { body: { email, password } });
  assert.equal(r.status, 200);
  tokens[key] = r.data.token;
  ids[key] = r.data.user.id;
};

function workingDate() {
  let d = addDays(nowLocal(env.timezone).date, 10); // демо-записи seed займають лише найближчі дні
  while (!env.workDays.includes(weekday(d))) d = addDays(d, 1);
  return d;
}

test('1. Реєстрація: валідація та унікальність пошти', async () => {
  const email = `e2e${unique}@test.local`;
  assert.equal((await call('POST', '/auth/register', { body: { email, password: 'short', phone: '+380501234567', name: 'Тест' } })).status, 400);
  assert.equal((await call('POST', '/auth/register', { body: { email, password: PASS, phone: '12', name: 'Тест' } })).status, 400);
  const ok = await call('POST', '/auth/register', { body: { email, password: PASS, phone: '+380 50 123 45 67', name: 'Тест Клієнт' } });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.role, 'client');
  assert.equal((await call('POST', '/auth/register', { body: { email, password: PASS, phone: '+380501234567', name: 'Тест' } })).status, 409);
  await login('newClient', email);
});

test('2. Авторизація: невірний пароль та розмежування ролей', async () => {
  assert.equal((await call('POST', '/auth/login', { body: { email: 'admin@sto.local', password: 'wrong-pass1' } })).status, 401);
  const unknown = await call('POST', '/auth/login', { body: { email: 'nobody@test.local', password: PASS } });
  assert.equal(unknown.status, 404);
  assert.equal(unknown.data.code, 'USER_NOT_FOUND');
  await login('admin', 'admin@sto.local');
  await login('mech', 'mechanic1@sto.local');
  await login('wh', 'warehouse@sto.local');
  assert.equal((await call('GET', '/users', { as: 'newClient' })).status, 403);
  assert.equal((await call('GET', '/users', { as: 'admin' })).status, 200);
  assert.equal((await call('GET', '/orders')).status, 401);
});

let booking; let order; const date = workingDate();

test('3. Онлайн-запис: слоти, бронювання, конфлікт зайнятого часу', async () => {
  const services = (await call('GET', '/services')).data;
  const service = services.find((s) => s.duration_min === 45);
  const slots = await call('GET', `/bookings/slots?serviceId=${service.id}&date=${date}`);
  assert.equal(slots.status, 200);
  assert.ok(slots.data.slots.length > 0);
  const time = slots.data.slots[0];
  const body = { serviceId: service.id, date, time, carModel: 'Toyota Camry', licensePlate: 'AA1234BB' };
  const r = await call('POST', '/bookings', { as: 'newClient', body });
  assert.equal(r.status, 201);
  booking = r.data;
  assert.equal(booking.status, 'confirmed'); // запис підтверджується автоматично

  // Слот не повинен зникнути повністю (є 3 пости), але після заповнення всіх — конфлікт
  const after1 = (await call('GET', `/bookings/slots?serviceId=${service.id}&date=${date}`)).data.slots;
  assert.ok(after1.includes(time)); // інші пости ще вільні
  for (let i = 0; i < 2; i += 1) {
    assert.equal((await call('POST', '/bookings', { body: { ...body, name: 'Гість', phone: '+380991112233', licensePlate: `GG000${i}` } })).status, 201);
  }
  const conflictRes = await call('POST', '/bookings', { body: { ...body, name: 'Гість', phone: '+380991112233' } });
  assert.equal(conflictRes.status, 409);
  assert.equal(conflictRes.data.code, 'SLOT_TAKEN');
  assert.equal((await call('POST', '/bookings', { body: { ...body, time: '09:00' } })).status, 400); // гість без контактів
  assert.equal((await call('POST', '/bookings', { as: 'admin', body })).status, 403); // співробітники записів не створюють
});

test('3b. Конкурентні запити на один слот: успішних рівно стільки, скільки вільних постів', async () => {
  const service = (await call('GET', '/services')).data.find((s) => s.duration_min === 150);
  const day = addDays(date, 1);
  const d = env.workDays.includes(weekday(day)) ? day : addDays(day, 1);
  const body = { serviceId: service.id, date: d, time: '09:00', carModel: 'Race Car', name: 'Гість', phone: '+380991112233' };
  const results = await Promise.all(Array.from({ length: 6 }, (_, i) =>
    call('POST', '/bookings', { body: { ...body, licensePlate: `RC000${i}` } })));
  const ok = results.filter((r) => r.status === 201).length;
  assert.equal(ok, 3);
  assert.ok(results.filter((r) => r.status !== 201).every((r) => r.status === 409));
});

test('4. Скасування запису звільняє слот; чужий запис скасувати не можна', async () => {
  assert.equal((await call('POST', `/bookings/${booking.id}/cancel`, { as: 'mech' })).status, 403);
  const c = await call('POST', `/bookings/${booking.id}/cancel`, { as: 'newClient' });
  assert.equal(c.data.status, 'cancelled');
  const again = await call('POST', `/bookings/${booking.id}/cancel`, { as: 'newClient' });
  assert.equal(again.status, 409);
});

test('5. Адміністратор: створення замовлення з запису, підбір майстра за спеціалізацією та навантаженням', async () => {
  const service = (await call('GET', '/services')).data.find((x) => x.specialization_name === 'Гальмівна система');
  const slots = (await call('GET', `/bookings/slots?serviceId=${service.id}&date=${date}`)).data.slots;
  const b = await call('POST', '/bookings', { as: 'newClient', body: { serviceId: service.id, date, time: slots[slots.length - 1], carModel: 'Audi A4', licensePlate: 'KA7777KA' } });
  assert.equal(b.status, 201);
  const o = await call('POST', '/orders', { as: 'admin', body: { bookingId: b.data.id, complaints: 'Скрип гальм' } });
  assert.equal(o.status, 201);
  order = o.data;
  assert.equal(order.status, 'new');
  assert.equal((await call('POST', '/orders', { as: 'admin', body: { bookingId: b.data.id } })).status, 409);

  const mechanics = (await call('GET', `/orders/mechanics?orderId=${order.id}`, { as: 'admin' })).data;
  assert.ok(mechanics.length >= 4);
  assert.equal(mechanics[0].matches, true); // першим іде майстер із потрібною спеціалізацією
  assert.ok(mechanics[0].specializations.includes('Гальмівна система'));
  assert.equal(typeof mechanics[0].active_orders, 'number');
  assert.ok(Array.isArray(mechanics[0].current_orders));
  const a = await call('PATCH', `/orders/${order.id}/assign`, { as: 'admin', body: { mechanicId: ids.mech } });
  assert.equal(a.data.status, 'diagnostics');
});

test('6. Майстер → склад: запит на запчастини, підтвердження зі списанням, відхилення', async () => {
  assert.equal((await call('GET', `/orders/assigned`, { as: 'mech' })).data.some((o) => o.id === order.id), true);
  const parts = (await call('GET', '/warehouse/parts', { as: 'mech' })).data;
  const pads = parts.find((p) => p.name.startsWith('Гальмівні'));
  const belt = parts.find((p) => p.name.startsWith('Ремінь'));
  const req = await call('POST', '/warehouse/requests', { as: 'mech', body: { orderId: order.id, partId: pads.id, quantity: 2 } });
  assert.equal(req.status, 201);
  assert.equal(req.data.availability, 'in_stock');
  const ap = await call('POST', `/warehouse/requests/${req.data.id}/approve`, { as: 'wh' });
  assert.equal(ap.data.status, 'approved');
  const stock = (await call('GET', '/warehouse/parts', { as: 'wh' })).data.find((p) => p.id === pads.id).quantity;
  assert.equal(stock, pads.quantity - 2);
  assert.equal((await call('POST', `/warehouse/requests/${req.data.id}/approve`, { as: 'wh' })).status, 409); // повторно

  const req2 = await call('POST', '/warehouse/requests', { as: 'mech', body: { orderId: order.id, partId: belt.id, quantity: 1 } });
  assert.equal(req2.data.availability, 'out_of_stock');
  assert.equal((await call('POST', `/warehouse/requests/${req2.data.id}/approve`, { as: 'wh' })).status, 409);
  const rej = await call('POST', `/warehouse/requests/${req2.data.id}/reject`, { as: 'wh', body: { reason: 'Немає на складі' } });
  assert.equal(rej.data.status, 'rejected');
  assert.equal((await call('GET', `/orders/${order.id}`, { as: 'admin' })).data.status, 'waiting_parts');
  const recv = await call('POST', `/warehouse/parts/${belt.id}/receive`, { as: 'wh', body: { quantity: 5, supplier: 'Постачальник' } });
  assert.equal(recv.data.quantity, belt.quantity + 5);
});

test('7. Виконання: статуси, рахунок PDF, оплата та закриття', async () => {
  assert.equal((await call('PATCH', `/orders/${order.id}/status`, { as: 'mech', body: { status: 'done' } })).status, 409); // waiting_parts -> done заборонено
  assert.equal((await call('PATCH', `/orders/${order.id}/status`, { as: 'mech', body: { status: 'in_progress' } })).data.status, 'in_progress');
  await call('PATCH', `/orders/${order.id}/work-description`, { as: 'mech', body: { description: 'Замінено колодки' } });
  assert.equal((await call('GET', `/orders/${order.id}/invoice`, { as: 'admin', raw: true })).status, 409); // ще не виконано
  assert.equal((await call('PATCH', `/orders/${order.id}/status`, { as: 'mech', body: { status: 'done' } })).data.status, 'done');

  // рахунок формує адміністратор; до цього клієнт його не бачить і закрити замовлення не можна
  assert.equal((await call('GET', `/orders/${order.id}/invoice`, { as: 'newClient', raw: true })).status, 409);
  assert.equal((await call('POST', `/orders/${order.id}/close`, { as: 'admin' })).data.code, 'NOT_ISSUED');
  assert.equal((await call('POST', `/orders/${order.id}/invoice`, { as: 'mech' })).status, 403);
  const issued = await call('POST', `/orders/${order.id}/invoice`, { as: 'admin' });
  assert.equal(issued.status, 200);
  assert.ok(issued.data.invoice_issued_at);

  const pdf = await call('GET', `/orders/${order.id}/invoice`, { as: 'newClient', raw: true });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  const buf = Buffer.from(await pdf.arrayBuffer());
  assert.equal(buf.subarray(0, 4).toString(), '%PDF');

  const closed = await call('POST', `/orders/${order.id}/close`, { as: 'admin' });
  assert.equal(closed.data.status, 'closed');
  assert.equal(closed.data.payment_status, 'paid');
  // після закриття замовлення запис клієнта має статус «Виконано» і не лишається серед активних
  const mine = (await call('GET', '/bookings/my', { as: 'newClient' })).data;
  assert.equal(mine.find((b) => b.id === order.booking_id).status, 'completed');
});

test('8. Вихід із системи анулює токен', async () => {
  const old = tokens.newClient;
  assert.equal((await call('POST', '/auth/logout', { as: 'newClient' })).status, 204);
  const r = await fetch(`${base}/users/me`, { headers: { Authorization: `Bearer ${old}` } });
  assert.equal(r.status, 401);
});

test('9. Адміністратор змінює спеціалізації майстра; для клієнта заборонено', async () => {
  const all = (await call('GET', '/specializations', { as: 'admin' })).data;
  assert.ok(all.length >= 6);
  assert.equal((await call('GET', '/specializations', { as: 'newClient' })).status, 401); // після виходу токен недійсний
  const set = await call('PUT', `/users/${ids.mech}/specializations`, { as: 'admin', body: { specializationIds: [all[0].id, all[1].id] } });
  assert.equal(set.status, 200);
  assert.equal(set.data.specializations.length, 2);
  assert.equal((await call('PUT', `/users/${ids.admin}/specializations`, { as: 'admin', body: { specializationIds: [all[0].id] } })).status, 400); // не майстер
});

test('10. Замовлення без запису: створюється, якщо є вільний пост у робочий час; журнал надходжень', async () => {
  const services = (await call('GET', '/services')).data;
  const oil = services.find((s) => s.duration_min === 45);
  const now = nowLocal(env.timezone);
  const fits = env.workDays.includes(weekday(now.date)) && now.minutes >= env.workStart && now.minutes + 45 <= env.workEnd;
  const r = await call('POST', '/orders/walk-in', { as: 'admin', body: { serviceId: oil.id, name: 'Випадковий Клієнт', phone: '+380991230000', carModel: 'Ford Focus', licensePlate: 'AB0001AB', complaints: 'Без запису' } });
  if (fits) {
    assert.equal(r.status, 201);
    assert.equal(r.data.status, 'new');
    assert.equal(r.data.contact_name, 'Випадковий Клієнт');
  } else {
    assert.equal(r.status, 409); // поза робочим часом
    assert.ok(['OUTSIDE_HOURS', 'DAY_OFF'].includes(r.data.code));
  }
  assert.equal((await call('POST', '/orders/walk-in', { as: 'mech', body: { serviceId: oil.id, name: 'X Y', phone: '+380991230000', carModel: 'Ford', licensePlate: 'AB0001AB' } })).status, 403);

  const journal = await call('GET', '/warehouse/receipts?pageSize=3', { as: 'wh' });
  assert.equal(journal.status, 200);
  assert.ok(journal.data.total >= 8);
  assert.equal(journal.data.items.length, 3);
  assert.ok(journal.data.items[0].received_at >= journal.data.items[1].received_at); // новіші зверху
  assert.ok(journal.data.items[0].received_by_name);
  assert.equal((await call('GET', '/warehouse/receipts', { as: 'admin' })).status, 403);
});
