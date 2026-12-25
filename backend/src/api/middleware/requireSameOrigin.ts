import { RequestHandler } from 'express';
import HttpError from '../../common/httpError';

/** Stops other websites from acting as whoever is signed in. Browsers set this header and pages cannot change it. */
const requireSameOrigin: RequestHandler = (req, _res, next) => {
  const site = req.headers['sec-fetch-site'];
  const isWrite = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  const isForeign = site === 'cross-site' || site === 'same-site';
  next(isWrite && isForeign ? new HttpError(403, 'That request came from another website.') : undefined);
};

export default requireSameOrigin;
