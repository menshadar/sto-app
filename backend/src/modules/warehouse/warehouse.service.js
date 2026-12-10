import { withTransaction } from '../../config/db.js';
import { badRequest, conflict, forbidden, notFound } from '../../utils/errors.js';
import * as orderRepo from '../orders/order.repository.js';
import * as repo from './warehouse.repository.js';

export const listParts = () => repo.listParts();
export const createPart = (data) => repo.insertPart(data);
export async function updatePart(id, data) {
  const part = await repo.updatePart(id, data);
  if (!part) throw notFound('Запчастину не знайдено');
  return part;
}
export async function removePart(id) {
  if (!(await repo.deactivatePart(id))) throw notFound('Запчастину не знайдено');
}

/** Оформлення надходження */
export async function receive(userId, id, { quantity, supplier }) {
  await withTransaction(async (db) => {
    if (!(await repo.lockPart(id, db))) throw notFound('Запчастину не знайдено');
    await repo.addQuantity(id, quantity, db);
    await repo.insertReceipt(id, quantity, supplier, userId, db);
  });
  return repo.findPart(id);
}

export const listReceipts = ({ partId, page, pageSize }) =>
  repo.listReceipts({ partId, limit: pageSize, offset: (page - 1) * pageSize });

export const listRequests = (filter) => repo.listRequests(filter);
export const listMyRequests = (mechanicId) => repo.listRequestsByMechanic(mechanicId);

export async function createRequest(user, { orderId, partId, quantity, comment }) {
  const order = await orderRepo.findById(orderId);
  if (!order) throw notFound('Замовлення не знайдено');
  if (order.mechanic_id !== user.id) throw forbidden('Замовлення призначене іншому майстру');
  if (!['diagnostics', 'in_progress', 'waiting_parts'].includes(order.status)) {
    throw conflict('Запит можна створити лише для замовлення в роботі або на діагностиці', 'BAD_STATUS');
  }
  if (!(await repo.findPart(partId))) throw badRequest('Запчастину не знайдено в каталозі');
  const id = await repo.insertRequest({ orderId, partId, mechanicId: user.id, quantity, comment });
  return repo.findRequest(id);
}

/** Підтвердження: перевірка залишку - списання - прив'язка до замовлення (в одній транзакції). */
export async function approveRequest(user, id) {
  await withTransaction(async (db) => {
    const request = await repo.lockRequest(id, db);
    if (!request) throw notFound('Запит не знайдено');
    if (request.status !== 'pending') throw conflict('Запит уже оброблено', 'ALREADY_PROCESSED');
    const part = await repo.lockPart(request.part_id, db);
    if (part.quantity < request.quantity) {
      throw conflict(`Недостатньо деталей на складі (є ${part.quantity}, потрібно ${request.quantity}). Відхиліть запит.`, 'OUT_OF_STOCK');
    }
    await repo.subtractQuantity(part.id, request.quantity, db);
    await repo.attachPartToOrder(request.order_id, part.id, request.id, request.quantity, part.price, db);
    await repo.resolveRequest(id, 'approved', user.id, null, db);
  });
  return repo.findRequest(id);
}

export async function rejectRequest(user, id, reason) {
  await withTransaction(async (db) => {
    const request = await repo.lockRequest(id, db);
    if (!request) throw notFound('Запит не знайдено');
    if (request.status !== 'pending') throw conflict('Запит уже оброблено', 'ALREADY_PROCESSED');
    await repo.resolveRequest(id, 'rejected', user.id, reason, db);
    await repo.pauseOrderForParts(request.order_id, db); // ремонт призупиняється до поставки
  });
  return repo.findRequest(id);
}
