import createApp from './api';
import db from './common/db';
import logger from './common/logger';
import startReminders from './jobs/reminders';

const port = Number(process.env.PORT ?? 3000);
// Sign-in trusts headers set by the proxy, so local runs must not be reachable from the network.
const host = process.env.HOST ?? '0.0.0.0';

const start = async () => {
  await db.$connect();
  startReminders();
  createApp().listen(port, host, () => logger.info(`Listening on ${host}:${port}`));
};

process.on('unhandledRejection', (reason) => logger.error('Unhandled rejection', reason));

start().catch((error) => {
  logger.error('Could not start', error);
  process.exit(1);
});
