import { User } from '@prisma/client';
import db, { Db } from '../common/db';

export default {
  list: () => db.activity.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),

  /** Adds a line to the admin page, such as "Dr. Patel" + "added Study Room B (DH3050)". */
  record: (actor: User, summary: string, client: Db = db) =>
    client.activity.create({ data: { actorName: actor.name, summary } }),
};
