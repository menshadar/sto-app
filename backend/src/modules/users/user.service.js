import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { withTransaction } from '../../config/db.js';
import { signToken } from '../../utils/token.js';
import { badRequest, conflict, forbidden, notFound, unauthorized } from '../../utils/errors.js';
import { sendEmail } from '../../services/email.service.js';
import * as repo from './user.repository.js';

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const sanitize = ({ token_version, password_hash, ...rest }) => rest; // eslint-disable-line no-unused-vars

export async function register({ email, password, phone, name }) {
  if (await repo.findByEmail(email)) throw conflict('Користувач з такою поштою вже існує', 'EMAIL_TAKEN');
  const user = await repo.create({ email, passwordHash: await bcrypt.hash(password, 10), name, phone });
  return sanitize(user);
}

export async function login({ email, password }) {
  const user = await repo.findByEmail(email);
  if (!user) {
    throw notFound('Користувача з такою поштою не знайдено. Перевірте адресу або зареєструйтесь.', 'USER_NOT_FOUND');
  }
  if (!(await bcrypt.compare(password, user.password_hash))) {
    throw unauthorized('Невірний пароль', 'BAD_CREDENTIALS');
  }
  if (!user.is_active) throw forbidden('Обліковий запис заблоковано', 'ACCOUNT_BLOCKED');
  return { token: signToken(user), user: sanitize(user) };
}

export const logout = (userId) => repo.bumpTokenVersion(userId); // анулює всі видані токени

export async function forgotPassword(email) {
  const user = await repo.findByEmail(email);
  if (!user || !user.is_active) return; // однакова відповідь незалежно від існування акаунта
  const token = crypto.randomBytes(32).toString('hex');
  await repo.createResetToken(user.id, sha256(token), new Date(Date.now() + 60 * 60 * 1000));
  await sendEmail({
    to: user.email,
    subject: 'Відновлення пароля — AUTOSERVICE PRO',
    text: `Для встановлення нового пароля перейдіть за посиланням (діє 1 годину):\n${env.frontendUrl}/reset-password?token=${token}`,
  });
}

export async function resetPassword({ token, password }) {
  await withTransaction(async (db) => {
    const row = await repo.findValidResetToken(sha256(token), db);
    if (!row) throw badRequest('Посилання недійсне або термін його дії минув', 'BAD_RESET_TOKEN');
    await repo.updatePassword(row.user_id, await bcrypt.hash(password, 10), db);
    await repo.markResetTokenUsed(row.id, db);
  });
}

export const getProfile = (user) => sanitize(user);
export const updateProfile = async (userId, data) => sanitize(await repo.updateProfile(userId, data));
export const listUsers = async () => (await repo.list()).map(sanitize);

export const listSpecializations = () => repo.listSpecializations();

export async function changeSpecializations(id, ids) {
  const user = await repo.findById(id);
  if (!user) throw notFound('Користувача не знайдено');
  if (user.role !== 'mechanic') throw badRequest('Спеціалізації можна вказати лише для майстра');
  await withTransaction((db) => repo.setSpecializations(id, [...new Set(ids)], db));
  return (await repo.list()).find((u) => u.id === id);
}

export async function changeRole(actor, id, role) {
  if (actor.id === id) throw badRequest('Не можна змінити власну роль');
  const user = await repo.setRole(id, role);
  if (!user) throw notFound('Користувача не знайдено');
  return sanitize(user);
}

export async function changeActive(actor, id, active) {
  if (actor.id === id) throw badRequest('Не можна заблокувати власний обліковий запис');
  const user = await repo.setActive(id, active);
  if (!user) throw notFound('Користувача не знайдено');
  return sanitize(user);
}
