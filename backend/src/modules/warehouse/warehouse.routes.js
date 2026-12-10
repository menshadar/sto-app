import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { idParam } from '../users/user.routes.js';
import * as c from './warehouse.controller.js';

const partBody = z.object({
  name: z.string().trim().min(2, 'Вкажіть назву запчастини').max(150),
  price: z.number().nonnegative('Ціна не може бути від\'ємною'),
  minQuantity: z.number().int().nonnegative().default(3),
});
const createPartBody = partBody.extend({ quantity: z.number().int().nonnegative().default(0) });
const receiveBody = z.object({
  quantity: z.number().int().positive('Кількість має бути більшою за 0'),
  supplier: z.string().trim().max(150).default(''),
});
const requestBody = z.object({
  orderId: z.number().int().positive(),
  partId: z.number().int().positive(),
  quantity: z.number().int().positive('Кількість має бути більшою за 0').max(1000),
  comment: z.string().trim().max(500).default(''),
});
const requestsQuery = z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional() });
const receiptsQuery = z.object({
  partId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});
const WM = authorize('warehouse_manager');

export const warehouseRouter = Router();
warehouseRouter.use(authenticate);
warehouseRouter.get('/parts', authorize('warehouse_manager', 'mechanic', 'administrator'), c.listParts);
warehouseRouter.post('/parts', WM, validate(createPartBody), c.createPart);
warehouseRouter.put('/parts/:id', WM, validate(idParam, 'params'), validate(partBody), c.updatePart);
warehouseRouter.delete('/parts/:id', WM, validate(idParam, 'params'), c.removePart);
warehouseRouter.post('/parts/:id/receive', WM, validate(idParam, 'params'), validate(receiveBody), c.receive);

warehouseRouter.get('/receipts', WM, validate(receiptsQuery, 'query'), c.receipts);
warehouseRouter.get('/requests', WM, validate(requestsQuery, 'query'), c.listRequests);
warehouseRouter.get('/requests/my', authorize('mechanic'), c.myRequests);
warehouseRouter.post('/requests', authorize('mechanic'), validate(requestBody), c.createRequest);
warehouseRouter.post('/requests/:id/approve', WM, validate(idParam, 'params'), c.approve);
warehouseRouter.post('/requests/:id/reject', WM, validate(idParam, 'params'),
  validate(z.object({ reason: z.string().trim().max(500).default('') })), c.reject);
