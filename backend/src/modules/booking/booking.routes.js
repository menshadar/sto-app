import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { authenticate, authorize, optionalAuth } from '../../middleware/auth.js';
import { email, phone, name, idParam } from '../users/user.routes.js';
import * as c from './booking.controller.js';

const serviceBody = z.object({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(1000).default(''),
  price: z.number().nonnegative(),
  durationMin: z.number().int().positive().max(600),
  specializationId: z.number().int().positive().nullable().optional(),
  isActive: z.boolean().default(true),
});

const slotsQuery = z.object({ serviceId: z.coerce.number().int().positive(), date: z.string() });
const bookingBody = z.object({
  serviceId: z.number().int().positive(),
  date: z.string(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Некоректний час'),
  carModel: z.string().trim().min(2, 'Вкажіть марку та модель автомобіля').max(100),
  licensePlate: z.string().trim().min(3, 'Вкажіть державний номер').max(20),
  vin: z.string().trim().toUpperCase().regex(/^[A-HJ-NPR-Z0-9]{17}$/, 'VIN має містити 17 символів').optional()
    .or(z.literal('').transform(() => undefined)),
  name: name.optional(),
  phone: phone.optional(),
  email: email.optional(),
  notes: z.string().trim().max(1000).optional(),
});
const listQuery = z.object({
  status: z.enum(['confirmed', 'in_service', 'completed', 'cancelled']).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

export const serviceRouter = Router();
serviceRouter.get('/', c.listServices);
serviceRouter.post('/', authenticate, authorize('administrator'), validate(serviceBody), c.createService);
serviceRouter.put('/:id', authenticate, authorize('administrator'), validate(idParam, 'params'), validate(serviceBody), c.updateService);

export const bookingRouter = Router();
bookingRouter.get('/slots', validate(slotsQuery, 'query'), c.slots);
bookingRouter.post('/', optionalAuth, validate(bookingBody), c.create);
bookingRouter.get('/my', authenticate, c.mine);
bookingRouter.get('/', authenticate, authorize('administrator'), validate(listQuery, 'query'), c.all);
bookingRouter.post('/:id/cancel', authenticate, validate(idParam, 'params'), c.cancel);
