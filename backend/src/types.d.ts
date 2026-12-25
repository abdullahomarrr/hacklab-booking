import { User } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      /** The signed-in user, set by the `authenticate` middleware. */
      user: User;
    }
  }
}
