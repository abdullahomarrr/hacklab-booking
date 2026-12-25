import { Router } from 'express';
import roomsModel from '../../models/roomsModel';
import { adminOnly, tcardOfficeOnly } from '../middleware/permissions';
import respond from '../respond';
import * as schemas from '../schemas';

const router = Router();

router.get(
  '/',
  respond(() => roomsModel.list()),
);
router.post(
  '/',
  adminOnly,
  respond((req) => roomsModel.create(req.user, schemas.newRoom.parse(req.body))),
);
router.put(
  '/:room',
  adminOnly,
  respond((req) => roomsModel.update(req.user, req.params.room, schemas.roomUpdate.parse(req.body))),
);
router.get(
  '/:room/schedule',
  respond((req) => {
    const { from, to } = schemas.schedule.parse(req.query);
    return roomsModel.getSchedule(req.user, req.params.room, from, to);
  }),
);

router.put(
  '/:room/access/:utorid',
  tcardOfficeOnly,
  respond((req) => roomsModel.setAccess(req.user, req.params.room, req.params.utorid, true)),
);
router.delete(
  '/:room/access/:utorid',
  tcardOfficeOnly,
  respond((req) => roomsModel.setAccess(req.user, req.params.room, req.params.utorid, false)),
);

export default router;
