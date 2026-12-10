import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { email, idParam, name, phone } from '../users/user.routes.js';
import * as c from './order.controller.js';

const createBody = z.object({
  bookingId: z.number().int().positive(),
  complaints: z.string().trim().max(2000).default(''),
});
const walkInBody = z.object({
  serviceId: z.number().int().positive(),
  clientId: z.number().int().positive().optional(),
  name: name.optional(),
  phone: phone.optional(),
  email: email.optional(),
  carModel: z.string().trim().min(2, 'Вкажіть марку та модель автомобіля').max(100),
  licensePlate: z.string().trim().min(3, 'Вкажіть державний номер').max(20),
  vin: z.string().trim().toUpperCase().regex(/^[A-HJ-NPR-Z0-9]{17}$/, 'VIN має містити 17 символів').optional()
    .or(z.literal('').transform(() => undefined)),
  complaints: z.string().trim().max(2000).default(''),
});
const listQuery = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});
const STATUSES = ['new', 'diagnostics', 'in_progress', 'waiting_parts', 'done', 'closed', 'cancelled'];

export const orderRouter = Router();
orderRouter.use(authenticate);
orderRouter.post('/', authorize('administrator'), validate(createBody), c.create);
orderRouter.post('/walk-in', authorize('administrator'), validate(walkInBody), c.walkIn);
orderRouter.get('/', authorize('administrator'), validate(listQuery, 'query'), c.all);
orderRouter.get('/assigned', authorize('mechanic'), c.assigned);
orderRouter.get('/my', authorize('client'), c.mine);
orderRouter.get('/mechanics', authorize('administrator'), validate(z.object({ orderId: z.coerce.number().int().positive().optional() }), 'query'), c.mechanics);
orderRouter.get('/:id', validate(idParam, 'params'), c.details);
orderRouter.get('/:id/invoice', authorize('administrator', 'client'), validate(idParam, 'params'), c.invoice);
orderRouter.post('/:id/invoice', authorize('administrator'), validate(idParam, 'params'), c.issueInvoice);
orderRouter.patch('/:id/assign', authorize('administrator'), validate(idParam, 'params'),
  validate(z.object({ mechanicId: z.number().int().positive() })), c.assign);
orderRouter.patch('/:id/status', authorize('administrator', 'mechanic'), validate(idParam, 'params'),
  validate(z.object({ status: z.enum(STATUSES) })), c.status);
orderRouter.patch('/:id/work-description', authorize('administrator', 'mechanic'), validate(idParam, 'params'),
  validate(z.object({ description: z.string().trim().max(5000) })), c.work);
orderRouter.post('/:id/close', authorize('administrator'), validate(idParam, 'params'), c.close);
