import { AccountRole } from '@prisma/client';
import { RequestHandler } from 'express';
import HttpError from '../../common/httpError';

/** Lets only the given roles through. Admins can do everything. */
export const allow =
  (...roles: AccountRole[]): RequestHandler =>
  (req, _res, next) =>
    next(
      req.user.role === AccountRole.admin || roles.includes(req.user.role)
        ? undefined
        : new HttpError(403, 'You do not have permission to do that.'),
    );

export const adminOnly = allow();
export const approversOnly = allow(AccountRole.approver);
export const tcardOfficeOnly = allow(AccountRole.tcard);
