import { createHash } from 'crypto';
import { AccountRole, Prisma, RequestStatus, User } from '@prisma/client';
import dayjs from 'dayjs';
import { Approval, Refusal } from '../api/schemas';
import db, { Db, inTransaction } from '../common/db';
import HttpError from '../common/httpError';
import { atHour, inToronto } from '../common/time';
import { UNDO_MINUTES } from '../config/bookingRules';
import { notify } from '../notifications';
import * as messages from '../notifications/messages';
import activityModel from './activityModel';
import { askForAccess, getApprovedStatus } from './access';
import { bookingInclude, FullBooking, lockBooking, UNDECIDED } from './requestsModel';
import { APPROVED, assertFree, findNearestFree, OPEN, overlapping, overlaps } from './slots';

const DISPLACED_REASON = 'Another request for this time was approved.';

/** Approvers review the rooms they are assigned to. Admins review every room. */
const reviewableBy = (user: User): Prisma.RequestWhereInput =>
  user.role === AccountRole.admin ? {} : { room: { approvers: { some: { utorid: user.utorid } } } };

const waitingFor = (user: User): Prisma.RequestWhereInput => ({
  ...reviewableBy(user),
  status: RequestStatus.pending,
  startDate: { gt: new Date() },
});

const canUndo = (booking: FullBooking, user: User): boolean =>
  booking.decidedByUtorid === user.utorid &&
  booking.displacedById === null &&
  booking.startDate > new Date() &&
  dayjs(booking.decidedAt).add(UNDO_MINUTES, 'minute').isAfter(dayjs());

/** Changes whenever the request or the ones it clashes with do, so nobody decides on something they have not seen. */
const getVersion = (booking: FullBooking, clashes: { id: string }[]): string => {
  const { title, description, people, roomName, startDate, endDate } = booking;
  const others = clashes.map((clash) => clash.id).sort();
  return createHash('sha256')
    .update(JSON.stringify([title, description, people, roomName, startDate, endDate, others]))
    .digest('hex');
};

const assertSeen = (version: string, booking: FullBooking, clashes: { id: string }[]) => {
  if (version !== getVersion(booking, clashes)) {
    throw new HttpError(409, 'This request just changed. Please look at it again before you decide.');
  }
};

/** Other requests waiting for some of the same time. */
const findClashes = (tx: Prisma.TransactionClient, booking: FullBooking) =>
  tx.request.findMany({
    where: { ...overlapping(booking.roomName, booking), status: RequestStatus.pending, id: { not: booking.id } },
    include: bookingInclude,
  });

/** Adds what an approver needs to decide: the rest of that day, clashes, and the author's track record. */
const toReviews = async (bookings: FullBooking[], user: User) => {
  if (bookings.length === 0) {
    return [];
  }
  const roomNames = [...new Set(bookings.map((booking) => booking.roomName))];
  const authors = [...new Set(bookings.map((booking) => booking.authorUtorid))];
  const starts = bookings.map((booking) => booking.startDate.getTime());

  const [others, access, history] = await Promise.all([
    db.request.findMany({
      where: {
        roomName: { in: roomNames },
        status: { in: OPEN },
        startDate: {
          gte: atHour(inToronto(new Date(Math.min(...starts))), 0),
          lte: atHour(inToronto(new Date(Math.max(...starts))), 23),
        },
      },
      include: { author: { select: { name: true } } },
      orderBy: { startDate: 'asc' },
    }),
    db.room.findMany({
      where: { roomName: { in: roomNames } },
      select: { roomName: true, userAccess: { where: { utorid: { in: authors } }, select: { utorid: true } } },
    }),
    db.request.groupBy({
      by: ['authorUtorid', 'status'],
      where: { authorUtorid: { in: authors }, startDate: { lt: new Date() } },
      _count: true,
    }),
  ]);

  const countPast = (utorid: string, statuses: RequestStatus[]) =>
    history
      .filter((row) => row.authorUtorid === utorid && statuses.includes(row.status))
      .reduce((total, row) => total + row._count, 0);
  const canOpen = ({ roomName, authorUtorid }: FullBooking) =>
    access.some((room) => room.roomName === roomName && room.userAccess.some((u) => u.utorid === authorUtorid));

  return bookings.map((booking) => {
    const sameDay = others.filter(
      (other) =>
        other.id !== booking.id &&
        other.roomName === booking.roomName &&
        inToronto(other.startDate).isSame(inToronto(booking.startDate), 'day'),
    );
    const toBlock = (other: (typeof others)[number]) => ({
      id: other.id,
      title: other.title,
      author: other.author.name,
      startDate: other.startDate,
      endDate: other.endDate,
    });
    const clashes = sameDay.filter((other) => other.status === RequestStatus.pending && overlaps(other, booking));
    return {
      id: booking.id,
      version: getVersion(booking, clashes),
      title: booking.title,
      description: booking.description,
      people: booking.people,
      startDate: booking.startDate,
      endDate: booking.endDate,
      status: booking.status,
      createdAt: booking.createdAt,
      reason: booking.reason,
      decidedBy: booking.decidedBy?.name ?? null,
      canUndo: canUndo(booking, user),
      room: {
        roomName: booking.room.roomName,
        friendlyName: booking.room.friendlyName,
        capacity: booking.room.capacity,
      },
      group: booking.group && { name: booking.group.name },
      author: {
        name: booking.author.name,
        pastBookings: countPast(booking.authorUtorid, APPROVED),
        pastDeclined: countPast(booking.authorUtorid, [RequestStatus.denied]),
      },
      needsTCard: booking.room.needTCardAccess && !canOpen(booking),
      booked: sameDay.filter((other) => APPROVED.includes(other.status)).map(toBlock),
      clashes: clashes.map(toBlock),
    };
  });
};

const findReviewable = async (id: string, user: User, client: Db = db): Promise<FullBooking> => {
  const booking = await client.request.findFirst({ where: { id, ...reviewableBy(user) }, include: bookingInclude });
  if (!booking) {
    throw new HttpError(404, 'That request does not exist, or is for a room you do not review.');
  }
  return booking;
};

/** Runs a decision with the room locked, on the booking as it is right then. */
const decide = async <T>(
  user: User,
  id: string,
  action: (tx: Prisma.TransactionClient, booking: FullBooking) => Promise<T>,
): Promise<T> => {
  await findReviewable(id, user);
  return inTransaction(async (tx) => {
    const booking = await lockBooking(tx, id);
    await findReviewable(id, user, tx); // it may have moved to a room they do not review
    return action(tx, booking);
  });
};

const assertWaiting = (booking: FullBooking) => {
  if (booking.status !== RequestStatus.pending) {
    const by = booking.decidedBy ? ` by ${booking.decidedBy.name}` : '';
    throw new HttpError(
      409,
      booking.status === RequestStatus.cancelled
        ? 'This request was cancelled.'
        : `This request was already decided${by}.`,
    );
  }
  if (booking.startDate <= new Date()) {
    throw new HttpError(409, 'The time for this request has already passed.');
  }
};

const decision = (user: User, reason: string | null) => ({
  decidedByUtorid: user.utorid,
  decidedAt: new Date(),
  reason,
});

const tellDeclined = async (booking: FullBooking, reason: string) =>
  notify(
    'BOOKING_STATUS_CHANGED',
    [booking.author],
    messages.declined(booking, reason, await findNearestFree(db, booking.roomName, booking)),
  );

const tellApproved = async (booking: FullBooking, displaced: FullBooking[]) => {
  const needsTCard = booking.status === RequestStatus.needTCard;
  await notify('BOOKING_STATUS_CHANGED', [booking.author], messages.approved(booking, booking.reason, needsTCard));
  await Promise.all(displaced.map((other) => tellDeclined(other, DISPLACED_REASON)));
  await askForAccess(booking);
};

export default {
  count: async (user: User): Promise<number> =>
    user.role === AccountRole.approver || user.role === AccountRole.admin
      ? db.request.count({ where: waitingFor(user) })
      : 0,

  /** Requests waiting for this approver, the soonest first. */
  list: async (user: User) =>
    toReviews(
      await db.request.findMany({
        where: waitingFor(user),
        include: bookingInclude,
        orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }],
      }),
      user,
    ),

  get: async (user: User, id: string) => (await toReviews([await findReviewable(id, user)], user))[0],

  /** Gives the author the room, and declines everyone else who asked for an overlapping time. */
  approve: async (user: User, id: string, { version, note }: Approval) => {
    const { booking, displaced } = await decide(user, id, async (tx, request) => {
      assertWaiting(request);
      await assertFree(tx, request.roomName, request);

      const losing = await findClashes(tx, request);
      assertSeen(version, request, losing);
      await tx.request.updateMany({
        where: { id: { in: losing.map((other) => other.id) } },
        data: { ...decision(user, DISPLACED_REASON), status: RequestStatus.denied, displacedById: id },
      });
      await activityModel.record(user, `approved “${request.title}” for ${request.author.name}`, tx);
      return {
        displaced: losing,
        booking: await tx.request.update({
          where: { id },
          data: {
            ...decision(user, note || null),
            status: await getApprovedStatus(tx, request.room, request.authorUtorid),
          },
          include: bookingInclude,
        }),
      };
    });
    void tellApproved(booking, displaced);
  },

  decline: async (user: User, id: string, { version, reason }: Refusal) => {
    const booking = await decide(user, id, async (tx, request) => {
      assertWaiting(request);
      assertSeen(version, request, await findClashes(tx, request));
      await activityModel.record(user, `declined “${request.title}” from ${request.author.name}`, tx);
      return tx.request.update({
        where: { id },
        data: { ...decision(user, reason), status: RequestStatus.denied },
        include: bookingInclude,
      });
    });
    void tellDeclined(booking, reason);
  },

  /** Takes back a recent decision, along with the requests it declined whose time is still free. */
  reopen: async (user: User, id: string) => {
    const reopened = await decide(user, id, async (tx, request) => {
      if (request.status === RequestStatus.cancelled) {
        throw new HttpError(409, 'This booking was cancelled, so there is nothing to undo.');
      }
      if (!canUndo(request, user) || ![RequestStatus.denied, ...APPROVED].includes(request.status)) {
        throw new HttpError(409, `You can undo your own decisions for ${UNDO_MINUTES} minutes.`);
      }
      if (request.status === RequestStatus.denied) {
        await assertFree(tx, request.roomName, request);
      }
      const day = inToronto(request.startDate);
      const booked = await tx.request.findMany({
        where: {
          ...overlapping(request.roomName, { startDate: atHour(day, 0), endDate: atHour(day, 23) }),
          status: { in: APPROVED },
          id: { not: id },
        },
      });
      const displaced = await tx.request.findMany({
        where: { displacedById: id, status: RequestStatus.denied },
        include: bookingInclude,
      });
      const bookings = [request, ...displaced.filter((other) => !booked.some((taken) => overlaps(other, taken)))];
      await tx.request.updateMany({
        where: { id: { in: bookings.map((booking) => booking.id) } },
        data: UNDECIDED,
      });
      await activityModel.record(user, `took back the decision on “${request.title}”`, tx);
      return bookings;
    });
    void Promise.all(
      reopened.map((booking) => notify('BOOKING_STATUS_CHANGED', [booking.author], messages.reopened(booking))),
    );
  },
};
