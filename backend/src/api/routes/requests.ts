import { Router } from 'express';
import requestsModel from '../../models/requestsModel';
import reviewsModel from '../../models/reviewsModel';
import { approversOnly } from '../middleware/permissions';
import { limitBookings } from '../middleware/rateLimits';
import respond from '../respond';
import * as schemas from '../schemas';

const router = Router();

router.param('id', (_req, _res, next, id) => next(schemas.uuid.safeParse(id).error));

router.get(
  '/',
  respond((req) => requestsModel.list(req.user)),
);
router.post(
  '/',
  ...limitBookings,
  respond((req) => requestsModel.create(req.user, schemas.booking.parse(req.body))),
);
router.put(
  '/:id',
  ...limitBookings,
  respond((req) => requestsModel.update(req.user, req.params.id, schemas.booking.parse(req.body))),
);
router.delete(
  '/:id',
  respond((req) => requestsModel.cancel(req.user, req.params.id)),
);

router.get(
  '/review',
  approversOnly,
  respond((req) => reviewsModel.list(req.user)),
);
router.get(
  '/:id/review',
  approversOnly,
  respond((req) => reviewsModel.get(req.user, req.params.id)),
);
router.put(
  '/:id/approve',
  approversOnly,
  respond((req) => reviewsModel.approve(req.user, req.params.id, schemas.approval.parse(req.body))),
);
router.put(
  '/:id/decline',
  approversOnly,
  respond((req) => reviewsModel.decline(req.user, req.params.id, schemas.refusal.parse(req.body))),
);
router.put(
  '/:id/reopen',
  approversOnly,
  respond((req) => reviewsModel.reopen(req.user, req.params.id)),
);

export default router;
