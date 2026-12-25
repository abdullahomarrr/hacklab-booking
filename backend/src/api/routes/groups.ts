import { Router } from 'express';
import groupsModel from '../../models/groupsModel';
import { limitGroups, limitInvites } from '../middleware/rateLimits';
import respond from '../respond';
import * as schemas from '../schemas';

const router = Router();

router.param('id', (_req, _res, next, id) => next(schemas.uuid.safeParse(id).error));
router.param('inviteId', (_req, _res, next, id) => next(schemas.uuid.safeParse(id).error));

router.get(
  '/',
  respond((req) => groupsModel.list(req.user)),
);
router.post(
  '/',
  ...limitGroups,
  respond((req) => groupsModel.create(req.user, schemas.groupName.parse(req.body).name)),
);
router.put(
  '/:id',
  respond((req) => groupsModel.rename(req.user, req.params.id, schemas.groupName.parse(req.body).name)),
);
router.delete(
  '/:id',
  respond((req) => groupsModel.remove(req.user, req.params.id)),
);

router.post(
  '/:id/join',
  respond((req) => groupsModel.join(req.user, req.params.id)),
);
router.post(
  '/:id/decline',
  respond((req) => groupsModel.declineInvite(req.user, req.params.id)),
);

router.post(
  '/:id/invites',
  ...limitInvites,
  respond((req) => groupsModel.invite(req.user, req.params.id, schemas.invite.parse(req.body).invitee)),
);
router.post(
  '/:id/invites/:inviteId/resend',
  ...limitInvites,
  respond((req) => groupsModel.resendInvite(req.user, req.params.id, req.params.inviteId)),
);
router.delete(
  '/:id/invites/:inviteId',
  respond((req) => groupsModel.withdrawInvite(req.user, req.params.id, req.params.inviteId)),
);

router.put(
  '/:id/members/:utorid',
  respond((req) =>
    groupsModel.changeRole(req.user, req.params.id, req.params.utorid, schemas.groupRole.parse(req.body).role),
  ),
);
router.delete(
  '/:id/members/:utorid',
  respond((req) => groupsModel.removeMember(req.user, req.params.id, req.params.utorid)),
);

export default router;
