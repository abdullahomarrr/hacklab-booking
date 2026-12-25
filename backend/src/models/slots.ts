import { Prisma, RequestStatus } from '@prisma/client';
import dayjs from 'dayjs';
import { Db } from '../common/db';
import HttpError from '../common/httpError';
import { atHour, inToronto, isWeekend } from '../common/time';
import { CLOSE_HOUR, MAX_DAYS_AHEAD, OPEN_HOUR } from '../config/bookingRules';

export interface Slot {
  startDate: Date;
  endDate: Date;
}

/** Bookings with these statuses hold the room. */
export const APPROVED: RequestStatus[] = [RequestStatus.completed, RequestStatus.needTCard];
/** Bookings with these statuses can still go ahead. */
export const OPEN: RequestStatus[] = [RequestStatus.pending, ...APPROVED];

/** Matches bookings that share any time with the slot. One ending at 4 PM leaves 4 PM free. */
export const overlapping = (roomName: string, { startDate, endDate }: Slot): Prisma.RequestWhereInput => ({
  roomName,
  startDate: { lt: endDate },
  endDate: { gt: startDate },
});

export const overlaps = (a: Slot, b: Slot): boolean => a.startDate < b.endDate && a.endDate > b.startDate;

export const toSlot = (startDate: Date, hours: number): Slot => ({
  startDate,
  endDate: dayjs(startDate).add(hours, 'hour').toDate(),
});

/** Throws unless the slot is in the future, on the hour, and inside opening hours on a weekday. */
export const assertAllowed = ({ startDate, endDate }: Slot) => {
  const start = inToronto(startDate);
  if (startDate <= new Date()) {
    throw new HttpError(400, 'That time has already started. Please pick a later one.');
  }
  if (startDate >= atHour(inToronto().add(MAX_DAYS_AHEAD + 1, 'day'), 0)) {
    throw new HttpError(400, `You can book up to ${MAX_DAYS_AHEAD} days ahead.`);
  }
  if (isWeekend(start)) {
    throw new HttpError(400, 'The room is closed on weekends.');
  }
  if (!startDate.getTime() || startDate.getTime() % 3_600_000 !== 0) {
    throw new HttpError(400, 'Bookings start on the hour.');
  }
  if (startDate < atHour(start, OPEN_HOUR) || endDate > atHour(start, CLOSE_HOUR)) {
    throw new HttpError(400, 'Bookings must be between 8 AM and 10 PM.');
  }
};

/**
 * Holds everyone else off these rooms until the transaction ends. Every change to a booking starts with this, so two
 * people can never be given the same slot, and nobody can slip past a limit by sending requests at the same moment.
 */
export const lockRooms = (tx: Prisma.TransactionClient, roomNames: string[]) =>
  tx.$queryRaw`SELECT 1 FROM "Room" WHERE "roomName" = ANY(${roomNames}) ORDER BY "roomName" FOR UPDATE`;

export const lockRoom = async (tx: Prisma.TransactionClient, roomName: string) => {
  await lockRooms(tx, [roomName]);
  const room = await tx.room.findUnique({ where: { roomName }, include: { approvers: true } });
  if (!room) {
    throw new HttpError(404, 'That room does not exist.');
  }
  return room;
};

export const assertFree = async (client: Db, roomName: string, slot: Slot, ignoreId?: string) => {
  const taken = await client.request.count({
    where: { ...overlapping(roomName, slot), status: { in: APPROVED }, id: { not: ignoreId } },
  });
  if (taken > 0) {
    throw new HttpError(409, 'Someone else has that time now. Please pick another one.');
  }
};

const SEARCH_DAYS = 14;

/** The free slot of the same length closest to a refused one: the same day first, then the days after. */
export const findNearestFree = async (client: Db, roomName: string, refused: Slot): Promise<Slot | null> => {
  const firstDay = inToronto(refused.startDate);
  const lastDay = firstDay.add(SEARCH_DAYS, 'day');
  const hours = dayjs(refused.endDate).diff(refused.startDate, 'hour');
  const booked = await client.request.findMany({
    where: {
      ...overlapping(roomName, { startDate: atHour(firstDay, 0), endDate: atHour(lastDay, 23) }),
      status: { in: APPROVED },
    },
    select: { startDate: true, endDate: true },
  });
  // Without a booking in the way, the approver has a reason we cannot see, so none of those hours are offered again.
  const isClash = booked.some((booking) => overlaps(booking, refused));
  const unavailable = isClash ? booked : [refused, ...booked];

  const starts = Array.from({ length: CLOSE_HOUR - OPEN_HOUR - hours + 1 }, (_, index) => OPEN_HOUR + index);
  const closestFirst = starts.sort((a, b) => Math.abs(a - firstDay.hour()) - Math.abs(b - firstDay.hour()));

  for (let offset = 0; offset < SEARCH_DAYS; offset += 1) {
    const day = firstDay.add(offset, 'day');
    const free = isWeekend(day)
      ? undefined
      : closestFirst
          .map((hour) => toSlot(atHour(day, hour), hours))
          .find((slot) => slot.startDate > new Date() && !unavailable.some((other) => overlaps(slot, other)));
    if (free) {
      return free;
    }
  }
  return null;
};
