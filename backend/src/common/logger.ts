import { createLogger, format, transports } from 'winston';

const isTest = process.env.NODE_ENV === 'test';

const logger = createLogger({
  level: process.env.LOG_LEVEL ?? 'info',
  silent: isTest,
  format: format.combine(format.errors({ stack: true }), format.timestamp(), format.json()),
  transports: [
    new transports.Console({ format: format.combine(format.timestamp(), format.splat(), format.simple()) }),
    ...(isTest
      ? []
      : [
          new transports.File({ filename: './logs/error.log', level: 'error' }),
          new transports.File({ filename: './logs/combined.log' }),
        ]),
  ],
});

export default logger;
