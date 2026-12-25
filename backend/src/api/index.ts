import express, { Express } from 'express';
import authenticate from './middleware/authenticate';
import { handleErrors, notFound } from './middleware/errors';
import { limitRequests } from './middleware/rateLimits';
import readBody from './middleware/readBody';
import requireSameOrigin from './middleware/requireSameOrigin';
import routes from './routes';
import door from './routes/door';

const createApp = (): Express => {
  const app = express();
  app.disable('x-powered-by');
  app.use(readBody);

  app.use('/joan6', door); // the screen outside each room, which has nobody signed in

  app.use(requireSameOrigin, authenticate, limitRequests, routes);
  app.use(notFound, handleErrors);
  return app;
};

export default createApp;
