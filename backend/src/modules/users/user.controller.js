import { asyncHandler } from '../../utils/errors.js';
import * as svc from './user.service.js';

export const register = asyncHandler(async (req, res) => res.status(201).json(await svc.register(req.body)));
export const login = asyncHandler(async (req, res) => res.json(await svc.login(req.body)));
export const logout = asyncHandler(async (req, res) => {
  await svc.logout(req.user.id);
  res.status(204).end();
});
export const forgotPassword = asyncHandler(async (req, res) => {
  await svc.forgotPassword(req.body.email);
  res.json({ message: 'Якщо така пошта зареєстрована, на неї надіслано лист з інструкцією' });
});
export const resetPassword = asyncHandler(async (req, res) => {
  await svc.resetPassword(req.body);
  res.json({ message: 'Пароль змінено. Увійдіть з новим паролем.' });
});
export const me = (req, res) => res.json(svc.getProfile(req.user));
export const updateMe = asyncHandler(async (req, res) => res.json(await svc.updateProfile(req.user.id, req.body)));
export const list = asyncHandler(async (req, res) => res.json(await svc.listUsers()));
export const specializations = asyncHandler(async (req, res) => res.json(await svc.listSpecializations()));
export const setSpecializations = asyncHandler(async (req, res) =>
  res.json(await svc.changeSpecializations(req.params.id, req.body.specializationIds)));
export const changeRole = asyncHandler(async (req, res) =>
  res.json(await svc.changeRole(req.user, req.params.id, req.body.role)));
export const changeActive = asyncHandler(async (req, res) =>
  res.json(await svc.changeActive(req.user, req.params.id, req.body.active)));
