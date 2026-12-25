import { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { isOverloaded } from '../../common/db';
import HttpError from '../../common/httpError';
import logger from '../../common/logger';

export const notFound: RequestHandler = (_req, _res, next) => next(new HttpError(404, 'Not found.'));

/** Express marks errors it raises itself, such as broken JSON or a bad URL, with a 4xx status. */
const isClientError = (error: { status?: unknown }) =>
  typeof error?.status === 'number' && error.status >= 400 && error.status < 500;

export const handleErrors: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
  } else if (error instanceof HttpError) {
    res.status(error.status).json({ message: error.message });
  } else if (error instanceof ZodError) {
    res.status(400).json({ message: error.issues[0].message });
  } else if (isClientError(error)) {
    res.status(error.status).json({ message: 'That request could not be read.' });
  } else if (isOverloaded(error)) {
    logger.error(`${req.method} ${req.path} took too long`, error);
    res.status(503).json({ message: 'The site is very busy right now. Please try again in a minute.' });
  } else {
    logger.error(`${req.method} ${req.path} failed`, error);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
};
