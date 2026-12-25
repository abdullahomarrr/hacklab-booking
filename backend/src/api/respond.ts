import { Request, RequestHandler } from 'express';

/** Turns a function that returns data into a route that sends it as JSON, and passes anything it throws on. */
const respond =
  (handler: (req: Request) => unknown): RequestHandler =>
  async (req, res, next) => {
    try {
      res.json((await handler(req)) ?? {});
    } catch (error) {
      next(error);
    }
  };

export default respond;
