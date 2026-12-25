import { Prisma, RequestStatus, User } from '@prisma/client';
import dayjs from 'dayjs';
import { RoomInput, RoomUpdate } from '../api/schemas';
import db, { inTransaction, isDuplicate } from '../common/db';
import HttpError from '../common/httpError';
import { atHour, inToronto } from '../common/time';
import { notify } from '../notifications';
import * as messages from '../notifications/messages';
import activityModel from './activityModel';
import { APPROVED, lockRoom, OPEN, overlapping } from './slots';

const MAX_SCHEDULE_DAYS = 70;

const approverSelect = { select: { utorid: true, name: true }, orderBy: { name: 'asc' } } as const;

/** Also keeps their roles from changing until the transaction ends. */
const assertCanApprove = async (tx: Prisma.TransactionClient, utorids: string[]) => {
  const allowed = await tx.$queryRaw<unknown[]>`
    SELECT 1 FROM "User" WHERE "utorid" = ANY(${utorids}) AND "role" IN ('approver', 'admin') FOR SHARE`;
  if (allowed.length !== new Set(utorids).size) {
    throw new HttpError(400, 'Only people with the Approver or Admin role can approve bookings.');
  }
};

const find = async (roomName: string) => {
  const room = await db.room.findUnique({ where: { roomName } });
  if (!room) {
    throw new HttpError(404, 'That room does not exist.');
  }
  return room;
};

/** Approved bookings that have not happened yet move along when the author's TCard starts or stops working. */
const moveBookings = (
  client: Prisma.TransactionClient,
  where: Prisma.RequestWhereInput,
  from: RequestStatus,
  to: RequestStatus,
) =>
  client.request.updateMany({ where: { ...where, status: from, endDate: { gt: new Date() } }, data: { status: to } });

export default {
  list: async () => {
    const rooms = await db.room.findMany({
      include: {
        approvers: approverSelect,
        _count: { select: { requests: { where: { status: RequestStatus.pending, startDate: { gt: new Date() } } } } },
      },
      orderBy: { roomName: 'asc' },
    });
    return rooms.map(({ _count, ...room }) => ({ ...room, waiting: _count.requests }));
  },

  /** What is booked or asked for in a room. Titles of requests nobody has approved yet stay private. */
  getSchedule: async (user: User, roomName: string, from: Date, to: Date) => {
    if (from >= to || dayjs(to).diff(from, 'day') > MAX_SCHEDULE_DAYS) {
      throw new HttpError(400, 'That is not a valid range of dates.');
    }
    await find(roomName);
    const bookings = await db.request.findMany({
      where: {
        ...overlapping(roomName, { startDate: from, endDate: to }),
        status: { in: OPEN },
      },
      orderBy: { startDate: 'asc' },
    });
    return bookings.map((booking) => {
      const isApproved = APPROVED.includes(booking.status);
      const isMine = booking.authorUtorid === user.utorid;
      return {
        id: booking.id,
        startDate: booking.startDate,
        endDate: booking.endDate,
        isApproved,
        isMine,
        title: isApproved || isMine ? booking.title : null,
      };
    });
  },

  /** Today and the coming weeks, for the screen by the door and the calendar feed. Only what a passer-by may see. */
  getPublicSchedule: async (roomName: string) => {
    const room = await find(roomName);
    const bookings = await db.request.findMany({
      where: { roomName, status: { in: APPROVED }, endDate: { gt: atHour(inToronto(), 0) } },
      include: { group: true },
      orderBy: { startDate: 'asc' },
      take: 500,
    });
    return {
      roomName,
      friendlyName: room.friendlyName,
      bookings: bookings.map((booking) => ({
        id: booking.id,
        title: booking.title,
        bookedBy: booking.group?.name ?? 'a student',
        start: booking.startDate,
        end: booking.endDate,
      })),
    };
  },

  create: async (user: User, { approvers, ...room }: RoomInput) => {
    try {
      await inTransaction(async (tx) => {
        await assertCanApprove(tx, approvers);
        await tx.room.create({
          data: { ...room, approvers: { connect: approvers.map((utorid) => ({ utorid })) } },
        });
      });
    } catch (error) {
      throw isDuplicate(error) ? new HttpError(409, `${room.roomName} already exists.`) : error;
    }
    await activityModel.record(user, `added ${room.friendlyName} (${room.roomName})`);
  },

  update: async (user: User, roomName: string, { approvers, ...changes }: RoomUpdate) => {
    await inTransaction(async (tx) => {
      const room = await lockRoom(tx, roomName);
      await assertCanApprove(tx, approvers ?? []);
      await tx.room.update({
        where: { roomName },
        data: { ...changes, approvers: approvers && { set: approvers.map((utorid) => ({ utorid })) } },
      });
      if (room.needTCardAccess && changes.needTCardAccess === false) {
        await moveBookings(tx, { roomName }, RequestStatus.needTCard, RequestStatus.completed);
      }
      if (!room.needTCardAccess && changes.needTCardAccess) {
        const withoutAccess = { roomName, author: { roomAccess: { none: { roomName } } } };
        await moveBookings(tx, withoutAccess, RequestStatus.completed, RequestStatus.needTCard);
      }
      await activityModel.record(user, `updated ${changes.friendlyName ?? room.friendlyName} (${roomName})`, tx);
    });
  },

  /** Records that the TCard office added or removed someone's access to a room. */
  setAccess: async (user: User, roomName: string, utorid: string, hasAccess: boolean) => {
    const room = await find(roomName);
    const person = await db.user.findUnique({ where: { utorid } });
    if (!person) {
      throw new HttpError(404, 'That person does not exist.');
    }
    await inTransaction(async (tx) => {
      await lockRoom(tx, roomName);
      await tx.room.update({
        where: { roomName },
        data: { userAccess: { [hasAccess ? 'connect' : 'disconnect']: { utorid } } },
      });
      const theirs = { roomName, authorUtorid: utorid };
      if (hasAccess) {
        await moveBookings(tx, theirs, RequestStatus.needTCard, RequestStatus.completed);
      } else if (room.needTCardAccess) {
        await moveBookings(tx, theirs, RequestStatus.completed, RequestStatus.needTCard);
      }
      const summary = hasAccess ? `gave ${person.name} access to` : `removed ${person.name}’s access to`;
      await activityModel.record(user, `${summary} ${roomName}`, tx);
    });
    void notify('ROOM_ACCESS_CHANGED', [person], messages.accessChanged(room, hasAccess));
  },
};
