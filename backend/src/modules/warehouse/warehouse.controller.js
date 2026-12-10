import { asyncHandler } from '../../utils/errors.js';
import * as svc from './warehouse.service.js';

export const listParts = asyncHandler(async (req, res) => res.json(await svc.listParts()));
export const createPart = asyncHandler(async (req, res) => res.status(201).json(await svc.createPart(req.body)));
export const updatePart = asyncHandler(async (req, res) => res.json(await svc.updatePart(req.params.id, req.body)));
export const removePart = asyncHandler(async (req, res) => {
  await svc.removePart(req.params.id);
  res.status(204).end();
});
export const receive = asyncHandler(async (req, res) => res.json(await svc.receive(req.user.id, req.params.id, req.body)));
export const receipts = asyncHandler(async (req, res) => res.json(await svc.listReceipts(req.query)));
export const listRequests = asyncHandler(async (req, res) => res.json(await svc.listRequests(req.query)));
export const myRequests = asyncHandler(async (req, res) => res.json(await svc.listMyRequests(req.user.id)));
export const createRequest = asyncHandler(async (req, res) => res.status(201).json(await svc.createRequest(req.user, req.body)));
export const approve = asyncHandler(async (req, res) => res.json(await svc.approveRequest(req.user, req.params.id)));
export const reject = asyncHandler(async (req, res) => res.json(await svc.rejectRequest(req.user, req.params.id, req.body.reason)));
