import { AccountRole } from '@prisma/client';
import { Dayjs } from 'dayjs';
import request from 'supertest';
import createApp from '../src/api';
import * as limits from '../src/api/middleware/rateLimits';
import db from '../src/common/db';
import { atHour, inToronto, isWeekend } from '../src/common/time';

export { db };

type Method = 'get' | 'post' | 'put' | 'delete';

/** A client that is signed in as someone. */
export const as = (utorid: string, app = createApp()) => {
  const send = (method: Method) => (path: string, body?: object) =>
    request(app)
      [method](path)
      .set({ utorid, http_mail: `${utorid}@mail.utoronto.ca`, http_cn: `Name of ${utorid}` })
      .send(body);
  return { get: send('get'), post: send('post'), put: send('put'), delete: send('delete') };
};

/** Empties the database, then adds four people and one room that `prof` approves for. */
export const reset = async (room: { needTCardAccess?: boolean; requestLimit?: number } = {}) => {
  const limiters = [...limits.limitRequests, limits.limitBookings[0], limits.limitGroups[0], limits.limitInvites[0]];
  limiters.forEach((limiter) => ['student1', 'student2', 'prof', 'boss', 'tcard'].forEach(limiter.resetKey));
  await db.$executeRaw`TRUNCATE "User", "Room", "Group", "Request", "Activity" CASCADE`;
  const roles: Record<string, AccountRole> = {
    student1: 'student',
    student2: 'student',
    prof: 'approver',
    boss: 'admin',
    tcard: 'tcard',
  };
  await db.user.createMany({
    data: Object.entries(roles).map(([utorid, role]) => ({
      utorid,
      role,
      email: `${utorid}@mail.utoronto.ca`,
      name: `Name of ${utorid}`,
      webhooks: {},
    })),
  });
  await db.room.create({
    data: {
      roomName: 'DH2014',
      friendlyName: 'Hacklab',
      capacity: 30,
      ...room,
      approvers: { connect: { utorid: 'prof' } },
    },
  });
};

/** A weekday at least `offset` weekdays from now, so tests never depend on the day they run. */
export const weekday = (offset: number): Dayjs => {
  let day = inToronto();
  for (let left = offset; left > 0;) {
    day = day.add(1, 'day');
    if (!isWeekend(day)) {
      left -= 1;
    }
  }
  return day;
};

export const at = (offset: number, hour: number): string => atHour(weekday(offset), hour).toISOString();

export const booking = (changes: object = {}) => ({
  roomName: 'DH2014',
  startDate: at(2, 14),
  hours: 2,
  title: 'Study session',
  description: 'Studying for the final.',
  people: 4,
  groupId: null,
  acceptsRules: true,
  ...changes,
});
