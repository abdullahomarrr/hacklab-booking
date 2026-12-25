import { Router } from 'express';
import { z } from 'zod';
import accountsModel from '../../models/accountsModel';
import { adminOnly, tcardOfficeOnly } from '../middleware/permissions';
import { limitWebhookTests } from '../middleware/rateLimits';
import respond from '../respond';
import * as schemas from '../schemas';

const router = Router();

router.get(
  '/',
  respond((req) => accountsModel.getProfile(req.user)),
);
router.put(
  '/',
  respond((req) => accountsModel.updateSettings(req.user, schemas.settings.parse(req.body))),
);
router.post(
  '/webhooks/:app/test',
  limitWebhookTests,
  respond((req) => accountsModel.testWebhook(req.user, z.enum(['discord', 'slack']).parse(req.params.app))),
);
router.get(
  '/people',
  tcardOfficeOnly,
  respond((req) => accountsModel.listPeople(schemas.peopleSearch.parse(req.query).search)),
);
router.put(
  '/:utorid/role',
  adminOnly,
  respond((req) => accountsModel.changeRole(req.user, req.params.utorid, schemas.accountRole.parse(req.body).role)),
);

export default router;
