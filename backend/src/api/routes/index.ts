import { Router } from 'express';
import activityModel from '../../models/activityModel';
import { adminOnly } from '../middleware/permissions';
import respond from '../respond';
import accounts from './accounts';
import groups from './groups';
import requests from './requests';
import rooms from './rooms';

const router = Router();

router.use('/accounts', accounts);
router.use('/groups', groups);
router.use('/rooms', rooms);
router.use('/requests', requests);
router.get(
  '/activity',
  adminOnly,
  respond(() => activityModel.list()),
);

export default router;
