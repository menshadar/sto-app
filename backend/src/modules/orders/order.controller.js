import { asyncHandler } from '../../utils/errors.js';
import * as svc from './order.service.js';

export const create = asyncHandler(async (req, res) => res.status(201).json(await svc.createFromBooking(req.body)));
export const walkIn = asyncHandler(async (req, res) => res.status(201).json(await svc.createWalkIn(req.body)));
export const all = asyncHandler(async (req, res) => res.json(await svc.listAll(req.query)));
export const assigned = asyncHandler(async (req, res) => res.json(await svc.listAssigned(req.user.id)));
export const mine = asyncHandler(async (req, res) => res.json(await svc.listMine(req.user.id)));
export const mechanics = asyncHandler(async (req, res) => res.json(await svc.listMechanics(req.query.orderId)));
export const details = asyncHandler(async (req, res) => res.json(await svc.getDetails(req.user, req.params.id)));
export const assign = asyncHandler(async (req, res) => res.json(await svc.assignMechanic(req.params.id, req.body.mechanicId)));
export const status = asyncHandler(async (req, res) => res.json(await svc.changeStatus(req.user, req.params.id, req.body.status)));
export const work = asyncHandler(async (req, res) =>
  res.json(await svc.updateWorkDescription(req.user, req.params.id, req.body.description)));
export const issueInvoice = asyncHandler(async (req, res) => res.json(await svc.issueInvoice(req.params.id)));
export const invoice = asyncHandler(async (req, res) => svc.sendInvoice(req.user, req.params.id, res));
export const close = asyncHandler(async (req, res) => res.json(await svc.closeOrder(req.params.id)));
