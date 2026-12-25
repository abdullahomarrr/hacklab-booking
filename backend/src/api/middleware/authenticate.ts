import { RequestHandler } from 'express';
import HttpError from '../../common/httpError';
import accountsModel from '../../models/accountsModel';

/** Names arrive as UTF-8, but Node reads headers as Latin-1. */
const decode = (header: string | string[] | undefined): string =>
  Buffer.from(String(header ?? ''), 'latin1')
    .toString('utf8')
    .trim();

/** Signs the user in from the headers Shibboleth adds, creating their account on the first visit. */
const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const { utorid, http_mail: email, http_cn: fullName, givenname, sn } = req.headers;
    if (!utorid || !email) {
      throw new HttpError(401, 'You are not signed in.');
    }
    req.user = await accountsModel.signIn({
      utorid: decode(utorid).toLowerCase(),
      email: decode(email).toLowerCase(),
      name: decode(fullName) || `${decode(givenname)} ${decode(sn)}`.trim(),
    });
    next();
  } catch (error) {
    next(error);
  }
};

export default authenticate;
