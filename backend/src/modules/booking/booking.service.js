import { env } from '../../config/env.js';
import { withTransaction } from '../../config/db.js';
import { availableSlots, toHHMM, toMinutes } from '../../utils/slots.js';
import { addDays, isRealDate, nowLocal, weekday } from '../../utils/time.js';
import { badRequest, conflict, forbidden, notFound } from '../../utils/errors.js';
import { sendEmail } from '../../services/email.service.js';
import * as repo from './booking.repository.js';

function validateDate(date) {
  if (!isRealDate(date)) throw badRequest('Некоректна дата', 'BAD_DATE');
  const today = nowLocal(env.timezone).date;
  if (date < today) throw badRequest('Не можна записатися на минулу дату', 'PAST_DATE');
  if (date > addDays(today, env.bookingHorizonDays)) {
    throw badRequest(`Запис доступний не далі ніж на ${env.bookingHorizonDays} днів уперед`, 'TOO_FAR');
  }
  if (!env.workDays.includes(weekday(date))) throw badRequest('У цей день СТО не працює', 'DAY_OFF');
}

/** Завантажує зайнятість постів на дату й повертає вільні слоти (алгоритм Interval Subtraction). */
async function computeSlots(date, durationMin, db) {
  const [bays, busy] = await Promise.all([repo.listBays(db), repo.busyByDate(date, db)]);
  const now = nowLocal(env.timezone);
  return availableSlots({
    workStart: env.workStart,
    workEnd: env.workEnd,
    step: env.slotStep,
    duration: durationMin,
    earliest: date === now.date ? now.minutes : 0,
    bays: bays.map((b) => ({
      id: b.id,
      busy: busy.filter((x) => x.bay_id === b.id).map((x) => [x.start_min, x.end_min]),
    })),
  });
}

async function requireService(id) {
  const service = await repo.findService(id);
  if (!service || !service.is_active) throw notFound('Послугу не знайдено');
  return service;
}

export const listServices = () => repo.listServices();
export const createService = (data) => repo.createService(data);
export async function updateService(id, data) {
  const s = await repo.updateService(id, data);
  if (!s) throw notFound('Послугу не знайдено');
  return s;
}

export async function getSlots({ serviceId, date }) {
  const service = await requireService(serviceId);
  validateDate(date);
  const slots = await computeSlots(date, service.duration_min, undefined);
  return { duration_min: service.duration_min, slots: slots.map((s) => s.time) };
}

export async function createBooking(user, input) {
  // Онлайн-запис — сценарій клієнта (або гостя); співробітники СТО записи не створюють
  if (user && user.role !== 'client') throw forbidden('Створювати онлайн-записи можуть лише клієнти', 'CLIENT_ONLY');
  const service = await requireService(input.serviceId);
  validateDate(input.date);
  const contactName = input.name ?? user?.name;
  const contactPhone = input.phone ?? user?.phone;
  if (!contactName || !contactPhone) throw badRequest('Вкажіть ім\'я та номер телефону', 'CONTACT_REQUIRED');
  const startMin = toMinutes(input.time);

  const booking = await withTransaction(async (db) => {
    // Серіалізуємо бронювання в межах доби, а exclusion-constraint у БД — остання лінія захисту
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`booking:${input.date}`]);
    const slot = (await computeSlots(input.date, service.duration_min, db)).find((s) => s.start === startMin);
    if (!slot) throw conflict('Обраний час уже зайнятий. Оберіть інший слот.', 'SLOT_TAKEN');
    return repo.insert({
      clientId: user?.id ?? null,
      serviceId: service.id,
      bayId: slot.bayId,
      start: `${input.date} ${input.time}:00`,
      end: `${input.date} ${toHHMM(startMin + service.duration_min)}:00`,
      contactName,
      contactPhone,
      contactEmail: input.email ?? user?.email ?? null,
      carModel: input.carModel,
      licensePlate: input.licensePlate,
      vin: input.vin ?? null,
      notes: input.notes ?? '',
    }, db);
  });

  sendEmail({
    to: booking.contact_email,
    subject: 'Запис на обслуговування підтверджено — AUTOSERVICE PRO',
    text: `Ваш запис підтверджено. Послуга «${service.name}» на ${input.date} о ${input.time}.\nАвтомобіль: ${input.carModel} (${input.licensePlate}).\nОрієнтовна вартість: ${service.price} грн.`,
  });
  return booking;
}

export const listMine = (userId) => repo.listByClient(userId);

export function listAll({ status, page, pageSize }) {
  return repo.listAll({ status, limit: pageSize, offset: (page - 1) * pageSize });
}

export async function cancel(user, id) {
  const booking = await repo.findById(id);
  if (!booking) throw notFound('Запис не знайдено');
  if (user.role !== 'administrator' && booking.client_id !== user.id) throw forbidden();
  if (booking.status !== 'confirmed') {
    throw conflict('Скасувати можна лише запис, обслуговування за яким ще не розпочато', 'CANNOT_CANCEL');
  }
  await repo.setStatus(id, 'cancelled'); // слот звільняється автоматично (exclusion-constraint ігнорує cancelled)
  return repo.findById(id);
}
