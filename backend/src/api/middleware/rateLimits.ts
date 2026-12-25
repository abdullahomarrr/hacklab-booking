import { Request, RequestHandler } from 'express';
import rateLimit, { MemoryStore, Options } from 'express-rate-limit';
import HttpError from '../../common/httpError';

const MINUTE = 60_000;

const limit = (max: number, minutes: number, message: string, options: Partial<Options> = {}) =>
  rateLimit({
    windowMs: minutes * MINUTE,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user.utorid,
    handler: (_req, _res, next) => next(new HttpError(429, message)),
    ...options,
  });

/**
 * A limit that mistakes, such as a missing field, do not count towards. The library's `skipFailedRequests` also
 * forgives requests whose sender hangs up early, although those still go through.
 */
const limitSuccesses = (max: number, message: string) => {
  const store = new MemoryStore();
  const forgiveMistakes: RequestHandler = (req, res, next) => {
    res.on('finish', () => {
      if (res.statusCode >= 400) {
        void store.decrement(req.user.utorid);
      }
    });
    next();
  };
  return [limit(max, 60, message, { store }), forgiveMistakes] as const;
};

const isRead = (req: Request) => req.method === 'GET' || req.method === 'HEAD';
const TOO_FAST = 'You are going too fast. Please wait a minute and try again.';

/** Applied to everything: a wide limit for reading, and a tighter one for changes. */
export const limitRequests = [limit(300, 1, TOO_FAST), limit(40, 1, TOO_FAST, { skip: isRead })];

export const limitBookings = limitSuccesses(15, 'You have sent a lot of requests. Please try again in an hour.');
export const limitGroups = limitSuccesses(10, 'You have created a lot of groups. Please try again in an hour.');
export const limitInvites = limitSuccesses(30, 'You have sent a lot of invites. Please try again in an hour.');
export const limitWebhookTests = limit(5, 5, 'You have sent a few tests already. Please wait five minutes.');
