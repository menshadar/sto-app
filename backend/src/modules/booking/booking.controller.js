import { asyncHandler } from '../../utils/errors.js';
import * as svc from './booking.service.js';

export const listServices = asyncHandler(async (req, res) => res.json(await svc.listServices()));
export const createService = asyncHandler(async (req, res) => res.status(201).json(await svc.createService(req.body)));
export const updateService = asyncHandler(async (req, res) => res.json(await svc.updateService(req.params.id, req.body)));

export const slots = asyncHandler(async (req, res) => res.json(await svc.getSlots(req.query)));
export const create = asyncHandler(async (req, res) => res.status(201).json(await svc.createBooking(req.user, req.body)));
export const mine = asyncHandler(async (req, res) => res.json(await svc.listMine(req.user.id)));
export const all = asyncHandler(async (req, res) => res.json(await svc.listAll(req.query)));
export const cancel = asyncHandler(async (req, res) => res.json(await svc.cancel(req.user, req.params.id)));
