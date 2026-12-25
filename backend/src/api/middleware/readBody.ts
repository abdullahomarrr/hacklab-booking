import express, { RequestHandler } from 'express';
import HttpError from '../../common/httpError';

/** Postgres cannot store the null character or half an emoji, and nobody types those by accident. */
const isStorable = (value: unknown) => typeof value !== 'string' || !/[\0\p{Surrogate}]/u.test(value);

const parseJson = express.json({
  limit: '20kb',
  reviver: (key, value) => {
    if (!isStorable(key) || !isStorable(value)) {
      throw new SyntaxError('This text cannot be stored.');
    }
    return value;
  },
});

const checkUrl: RequestHandler = (req, _res, next) =>
  next(req.originalUrl.includes('%00') ? new HttpError(400, 'That request could not be read.') : undefined);

export default [checkUrl, parseJson];
