import { env } from '../../config/env.js';
import { withTransaction } from '../../config/db.js';
import { findFreeBay } from '../../utils/slots.js';
import { nowLocal, weekday } from '../../utils/time.js';
import { toHHMM } from '../../utils/slots.js';
import { badRequest, conflict, forbidden, notFound } from '../../utils/errors.js';
import { renderInvoiceBuffer, writeInvoicePdf } from '../../services/invoice.service.js';
import * as bookingRepo from '../booking/booking.repository.js';
import * as userRepo from '../users/user.repository.js';
import { sendEmail } from '../../services/email.service.js';
import * as repo from './order.repository.js';

// Допустимі переходи статусів замовлення
export const TRANSITIONS = {
  new: ['diagnostics', 'cancelled'],
  diagnostics: ['in_progress', 'waiting_parts', 'cancelled'],
  waiting_parts: ['in_progress', 'cancelled'],
  in_progress: ['waiting_parts', 'done', 'cancelled'],
  done: ['in_progress'],
  closed: [],
  cancelled: [],
};
const MECHANIC_TARGETS = ['in_progress', 'waiting_parts', 'done'];

async function load(id) {
  const order = await repo.findById(id);
  if (!order) throw notFound('Замовлення не знайдено');
  return order;
}

function assertCanView(user, order) {
  const ok = user.role === 'administrator'
    || (user.role === 'mechanic' && order.mechanic_id === user.id)
    || (user.role === 'client' && order.client_id === user.id);
  if (!ok) throw forbidden();
}

export async function createFromBooking({ bookingId, complaints }) {
  const orderId = await withTransaction(async (db) => {
    const booking = await repo.lockBooking(bookingId, db);
    if (!booking) throw notFound('Запис не знайдено');
    if (booking.has_order) throw conflict('Для цього запису замовлення вже створено', 'ORDER_EXISTS');
    if (booking.status !== 'confirmed') {
      throw conflict('Створити замовлення можна лише на основі активного запису', 'BAD_BOOKING_STATUS');
    }
    const id = await repo.insert({ bookingId, complaints, laborPrice: booking.service_price }, db);
    await repo.setBookingStatus(bookingId, 'in_service', db);
    return id;
  });
  return repo.findById(orderId);
}

export const listAll = ({ page, pageSize }) => repo.listAll({ limit: pageSize, offset: (page - 1) * pageSize });
export const listAssigned = (mechanicId) => repo.listByMechanic(mechanicId);
export const listMine = (clientId) => repo.listByClient(clientId);
export async function listMechanics(orderId) {
  const order = orderId ? await load(orderId) : null;
  return repo.mechanicsWithLoad(order?.specialization_id ?? null);
}

export async function getDetails(user, id) {
  const order = await load(id);
  assertCanView(user, order);
  return { ...order, parts: await repo.listParts(id), requests: await repo.listRequests(id) };
}

export async function assignMechanic(id, mechanicId) {
  const order = await load(id);
  if (['done', 'closed', 'cancelled'].includes(order.status)) {
    throw conflict('Не можна змінити майстра для завершеного замовлення', 'BAD_STATUS');
  }
  if (!(await repo.findMechanic(mechanicId))) throw badRequest('Майстра не знайдено або його заблоковано');
  await repo.setMechanic(id, mechanicId, order.status === 'new' ? 'diagnostics' : order.status);
  return repo.findById(id);
}

export async function changeStatus(user, id, status) {
  const order = await load(id);
  if (user.role === 'mechanic') {
    if (order.mechanic_id !== user.id) throw forbidden();
    if (!MECHANIC_TARGETS.includes(status)) throw forbidden('Майстер не може встановити цей статус');
  }
  if (status === 'closed') throw badRequest('Для закриття замовлення використовуйте оплату рахунку');
  if (!TRANSITIONS[order.status].includes(status)) {
    throw conflict(`Перехід зі статусу «${order.status}» у «${status}» неможливий`, 'BAD_TRANSITION');
  }
  if (status === 'in_progress' && !order.mechanic_id) throw conflict('Спочатку призначте майстра', 'NO_MECHANIC');
  await repo.setStatus(id, status);
  if (status === 'cancelled') await repo.setBookingStatus(order.booking_id, 'cancelled');
  const updated = await repo.findById(id);
  return updated;
}

export async function updateWorkDescription(user, id, text) {
  const order = await load(id);
  if (user.role === 'mechanic' && order.mechanic_id !== user.id) throw forbidden();
  if (['closed', 'cancelled'].includes(order.status)) throw conflict('Замовлення вже закрито', 'BAD_STATUS');
  await repo.setWorkDescription(id, text);
  return repo.findById(id);
}

export async function sendInvoice(user, id, res) {
  const order = await load(id);
  if (user.role === 'client' && order.client_id !== user.id) throw forbidden();
  if (!['done', 'closed'].includes(order.status)) {
    throw conflict('Рахунок формується після завершення робіт', 'NOT_DONE');
  }
  // клієнт бачить рахунок лише після того, як його сформував адміністратор
  if (user.role === 'client' && !order.invoice_issued_at) throw conflict('Рахунок ще не сформовано', 'NOT_ISSUED');
  const parts = await repo.listParts(id);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="invoice-${id}.pdf"`);
  writeInvoicePdf(order, parts, res);
}

/**
 * Формування рахунку адміністратором : фіксує дату формування
 * та надсилає PDF-рахунок клієнту на пошту. Повторний виклик — повторна відправка.
 */
export async function issueInvoice(id) {
  const order = await load(id);
  if (order.status !== 'done') throw conflict('Рахунок формується після завершення робіт (статус «Виконано»)', 'NOT_DONE');
  await repo.markInvoiceIssued(id);
  const updated = await repo.findById(id);
  let emailed = false;
  if (updated.contact_email) {
    try {
      const pdf = await renderInvoiceBuffer(updated, await repo.listParts(id));
      await sendEmail({
        to: updated.contact_email,
        subject: `Рахунок за замовленням №${id} — AUTOSERVICE PRO`,
        text: `Роботи за замовленням №${id} (${updated.service_name}, ${updated.car_model}) завершено.\nСума до оплати: ${Number(updated.total).toFixed(2)} грн.\nРахунок у форматі PDF додано до листа, також він доступний у вашому особистому кабінеті.`,
        attachments: [{ filename: `invoice-${id}.pdf`, contentType: 'application/pdf', content: pdf }],
      });
      emailed = true;
    } catch (err) {
      console.error('Не вдалося надіслати рахунок на пошту:', err.message);
    }
  }
  return { ...updated, emailed };
}

/** Клієнт оплатив рахунок — адміністратор закриває замовлення. */
export async function closeOrder(id) {
  const order = await load(id);
  if (order.status !== 'done') throw conflict('Закрити можна лише виконане замовлення', 'NOT_DONE');
  if (!order.invoice_issued_at) throw conflict('Спершу сформуйте рахунок', 'NOT_ISSUED');
  await repo.close(id);
  await repo.setBookingStatus(order.booking_id, 'completed'); // візит завершено — зникає з активних записів клієнта
  return repo.findById(id);
}

/**
 * Замовлення для клієнта без попереднього запису  створюється «запис на зараз»,
 * якщо протягом робочого дня є вільний пост на всю тривалість послуги.
 */
export async function createWalkIn(input) {
  const service = await bookingRepo.findService(input.serviceId);
  if (!service || !service.is_active) throw notFound('Послугу не знайдено');
  let { name, phone, email } = input;
  let clientId = null;
  if (input.clientId) {
    const client = await userRepo.findById(input.clientId);
    if (!client || client.role !== 'client') throw badRequest('Клієнта не знайдено');
    clientId = client.id;
    name ??= client.name; phone ??= client.phone; email ??= client.email;
  }
  if (!name || !phone) throw badRequest('Вкажіть ім’я та телефон клієнта', 'CONTACT_REQUIRED');

  const now = nowLocal(env.timezone);
  const start = now.minutes;
  const end = start + service.duration_min;
  if (!env.workDays.includes(weekday(now.date))) throw conflict('Сьогодні СТО не працює', 'DAY_OFF');
  if (start < env.workStart || end > env.workEnd) {
    throw conflict('Послугу не вдасться виконати в межах робочого дня. Створіть запис на інший час.', 'OUTSIDE_HOURS');
  }

  const orderId = await withTransaction(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`booking:${now.date}`]);
    const [bays, busy] = await Promise.all([bookingRepo.listBays(db), bookingRepo.busyByDate(now.date, db)]);
    const bayId = findFreeBay(
      bays.map((b) => ({ id: b.id, busy: busy.filter((x) => x.bay_id === b.id).map((x) => [x.start_min, x.end_min]) })),
      start, service.duration_min);
    if (!bayId) throw conflict('Немає вільного поста на потрібний час. Зачекайте або запишіть клієнта на інший час.', 'NO_FREE_BAY');
    const booking = await bookingRepo.insert({
      clientId, serviceId: service.id, bayId,
      start: `${now.date} ${toHHMM(start)}:00`, end: `${now.date} ${toHHMM(end)}:00`,
      contactName: name, contactPhone: phone, contactEmail: email ?? null,
      carModel: input.carModel, licensePlate: input.licensePlate, vin: input.vin ?? null, notes: 'Замовлення без попереднього запису',
    }, db);
    const id = await repo.insert({ bookingId: booking.id, complaints: input.complaints, laborPrice: service.price }, db);
    await repo.setBookingStatus(booking.id, 'in_service', db);
    return id;
  });
  return repo.findById(orderId);
}
