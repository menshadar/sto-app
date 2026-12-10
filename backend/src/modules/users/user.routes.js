import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import * as c from './user.controller.js';

export const email = z.string().trim().toLowerCase().email('Некоректна електронна пошта').max(255);
export const password = z.string()
  .min(8, 'Пароль має містити щонайменше 8 символів')
  .max(64, 'Пароль не може перевищувати 64 символи')
  .regex(/[A-Za-z]/, 'Пароль має містити хоча б одну латинську літеру')
  .regex(/\d/, 'Пароль має містити хоча б одну цифру');
export const phone = z.string().transform((s) => s.replace(/[\s\-()]/g, ''))
  .pipe(z.string().regex(/^\+?\d{10,13}$/, 'Некоректний номер телефону'));
export const name = z.string().trim().min(2, 'Ім\'я має містити щонайменше 2 символи').max(100);
export const idParam = z.object({ id: z.coerce.number().int().positive() });

const registerSchema = z.object({ email, password, phone, name });
const loginSchema = z.object({ email, password: z.string().min(1, 'Введіть пароль') });
const profileSchema = z.object({ name, phone });

export const authRouter = Router();
authRouter.post('/register', validate(registerSchema), c.register);
authRouter.post('/login', validate(loginSchema), c.login);
authRouter.post('/logout', authenticate, c.logout);
authRouter.post('/forgot-password', validate(z.object({ email })), c.forgotPassword);
authRouter.post('/reset-password', validate(z.object({ token: z.string().min(10), password })), c.resetPassword);

export const userRouter = Router();
userRouter.use(authenticate);
userRouter.get('/me', c.me);
userRouter.patch('/me', validate(profileSchema), c.updateMe);
userRouter.get('/', authorize('administrator'), c.list);
userRouter.patch('/:id/role', authorize('administrator'), validate(idParam, 'params'),
  validate(z.object({ role: z.enum(['client', 'administrator', 'mechanic', 'warehouse_manager']) })), c.changeRole);
userRouter.put('/:id/specializations', authorize('administrator'), validate(idParam, 'params'),
  validate(z.object({ specializationIds: z.array(z.number().int().positive()).max(20) })), c.setSpecializations);
userRouter.patch('/:id/active', authorize('administrator'), validate(idParam, 'params'),
  validate(z.object({ active: z.boolean() })), c.changeActive);

export const specializationRouter = Router();
specializationRouter.get('/', authenticate, authorize('administrator'), c.specializations);
