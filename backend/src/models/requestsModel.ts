import { AccountRole, GroupRole, Prisma, RequestStatus, User } from '@prisma/client';
import dayjs from 'dayjs';
import { BookingInput } from '../api/schemas';
import db, { inTransaction } from '../common/db';
import HttpError from '../common/httpError';
import { notify } from '../notifications';
import * as messages from '../notifications/messages';
import { askForAccess, getApprovedStatus } from './access';
import {
  assertAllowed,
  assertFree,
  findNearestFree,
  lockRoom,
  lockRooms,
  OPEN,
  overlapping,
  Slot,
  toSlot,
} from './slots';

const HISTORY_MONTHS = 12;

/** Everything needed to describe a booking and tell people about it. */
export const bookingInclude = {
  room: true,
  author: true,
  group: { include: { members: { include: { user: true } } } },
  decidedBy: { select: { name: true } },
} satisfies Prisma.RequestInclude;

export type FullBooking = Prisma.RequestGetPayload<{ include: typeof bookingInclude }>;

const canManage = (booking: FullBooking, user: User): boolean =>
  booking.authorUtorid === user.utorid ||
  !!booking.group?.members.some((member) => member.utorid === user.utorid && member.role === GroupRole.manager);

const toView = async (booking: FullBooking, user: User) => {
  const isDeclined = booking.status === RequestStatus.denied && booking.startDate > new Date();
  return {
    id: booking.id,
    title: booking.title,
    description: canManage(booking, user) ? booking.description : null,
    people: booking.people,
    startDate: booking.startDate,
    endDate: booking.endDate,
    status: booking.status,
    createdAt: booking.createdAt,
    room: {
      roomName: booking.room.roomName,
      friendlyName: booking.room.friendlyName,
      building: booking.room.building,
    },
    group: booking.group && {
      id: booking.group.id,
      name: booking.group.name,
      size: booking.group.members.length,
    },
    author: { utorid: booking.author.utorid, name: booking.author.name },
    canManage: canManage(booking, user),
    decidedBy: booking.decidedBy?.name ?? null,
    reason: booking.reason,
    suggestion: isDeclined ? await findNearestFree(db, booking.roomName, booking) : null,
  };
};

type Room = Awaited<ReturnType<typeof lockRoom>>;

const assertInGroup = async (tx: Prisma.TransactionClient, user: User, groupId: string) => {
  const member = await tx.groupMember.findUnique({ where: { groupId_utorid: { groupId, utorid: user.utorid } } });
  if (!member) {
    throw new HttpError(403, 'You can only book for groups you are in.');
  }
};

const assertWithinLimits = async (
  tx: Prisma.TransactionClient,
  room: Room,
  authorUtorid: string,
  groupId: string | null,
  ignoreId?: string,
) => {
  const waiting = {
    roomName: room.roomName,
    status: RequestStatus.pending,
    startDate: { gt: new Date() },
    id: { not: ignoreId },
  };
  if ((await tx.request.count({ where: { ...waiting, authorUtorid } })) >= room.requestLimit) {
    throw new HttpError(
      429,
      `You already have ${room.requestLimit} requests waiting for this room. Please wait for an answer first.`,
    );
  }
  if (groupId && (await tx.request.count({ where: { ...waiting, groupId } })) >= room.requestLimit) {
    throw new HttpError(429, `This group already has ${room.requestLimit} requests waiting for this room.`);
  }
};

/** Everything a new or changed booking must pass. Runs with the room locked. */
const assertBookable = async (
  tx: Prisma.TransactionClient,
  authorUtorid: string,
  room: Room,
  input: BookingInput,
  slot: Slot,
  ignoreId?: string,
) => {
  if (room.approvers.length === 0) {
    throw new HttpError(409, 'Nobody can approve bookings for this room yet.');
  }
  if (room.capacity && input.people > room.capacity) {
    throw new HttpError(400, `The room holds ${room.capacity} people.`);
  }
  await assertFree(tx, room.roomName, slot, ignoreId);
  const own = await tx.request.count({
    where: {
      ...overlapping(room.roomName, slot),
      status: RequestStatus.pending,
      authorUtorid,
      id: { not: ignoreId },
    },
  });
  if (own > 0) {
    throw new HttpError(409, 'You already have a request that overlaps this time.');
  }
  await assertWithinLimits(tx, room, authorUtorid, input.groupId, ignoreId);
};

const toData = (input: BookingInput, slot: Slot) => ({
  title: input.title,
  description: input.description,
  people: input.people,
  groupId: input.groupId,
  roomName: input.roomName,
  ...slot,
});

/** People who approve for a room do not have to ask themselves, unless someone else is waiting for the same time. */
const needsReview = async (tx: Prisma.TransactionClient, room: Room, user: User, slot: Slot, ignoreId?: string) =>
  !room.approvers.some((approver) => approver.utorid === user.utorid) ||
  (await tx.request.count({
    where: { ...overlapping(room.roomName, slot), status: RequestStatus.pending, id: { not: ignoreId } },
  })) > 0;

const approvedBy = (user: User, status: RequestStatus) => ({
  status,
  decidedByUtorid: user.utorid,
  decidedAt: new Date(),
  reason: null,
  displacedById: null,
});

export const UNDECIDED = {
  status: RequestStatus.pending,
  decidedByUtorid: null,
  decidedAt: null,
  reason: null,
  displacedById: null,
};

/** Tells whoever has to act now: the approvers, or the TCard office when nobody has to approve it. */
const tellWhoIsNext = async (booking: FullBooking, approvers: User[]) => {
  if (booking.status === RequestStatus.pending) {
    await notify('BOOKING_APPROVAL_REQUESTED', approvers, messages.approvalRequested(booking));
  }
  await askForAccess(booking);
};

const announce = async (booking: FullBooking, approvers: User[]) => {
  await tellWhoIsNext(booking, approvers);
  const teammates = booking.group?.members.map((member) => member.user) ?? [];
  await notify(
    'GROUP_BOOKING_CREATED',
    teammates.filter((teammate) => teammate.utorid !== booking.authorUtorid),
    messages.groupBooked(booking, booking.status !== RequestStatus.pending),
  );
};

const find = async (id: string): Promise<FullBooking> => {
  const booking = await db.request.findUnique({ where: { id }, include: bookingInclude });
  if (!booking) {
    throw new HttpError(404, 'That booking does not exist.');
  }
  return booking;
};

/** Fetches a booking the user may change. To everyone else it looks like it is not there. */
const findOwn = async (id: string, user: User): Promise<FullBooking> => {
  const booking = await find(id);
  if (!canManage(booking, user) && user.role !== AccountRole.admin) {
    throw new HttpError(404, 'That booking does not exist.');
  }
  return booking;
};

/** Locks the room a booking is in, and the one it moves to if there is one, then reads the booking as it is now. */
export const lockBooking = async (
  tx: Prisma.TransactionClient,
  id: string,
  nextRoom?: string,
): Promise<FullBooking> => {
  const { roomName } = await tx.request.findUniqueOrThrow({ where: { id } });
  await lockRooms(tx, [roomName, nextRoom ?? roomName]);
  const booking = await tx.request.findUniqueOrThrow({ where: { id }, include: bookingInclude });
  if (booking.roomName !== roomName) {
    throw new HttpError(409, 'Someone just changed this booking. Please try again.');
  }
  return booking;
};

export default {
  /** The user's own bookings and their groups' bookings, oldest first. */
  list: async (user: User) => {
    const bookings = await db.request.findMany({
      where: {
        endDate: { gt: dayjs().subtract(HISTORY_MONTHS, 'month').toDate() },
        OR: [{ authorUtorid: user.utorid }, { group: { members: { some: { utorid: user.utorid } } } }],
      },
      include: bookingInclude,
      orderBy: { startDate: 'asc' },
    });
    return Promise.all(bookings.map((booking) => toView(booking, user)));
  },

  create: async (user: User, input: BookingInput) => {
    const slot = toSlot(input.startDate, input.hours);
    assertAllowed(slot);
    const { booking, approvers } = await inTransaction(async (tx) => {
      const room = await lockRoom(tx, input.roomName);
      if (input.groupId) {
        await assertInGroup(tx, user, input.groupId);
      }
      await assertBookable(tx, user.utorid, room, input, slot);
      const decision = (await needsReview(tx, room, user, slot))
        ? UNDECIDED
        : approvedBy(user, await getApprovedStatus(tx, room, user.utorid));
      return {
        approvers: room.approvers,
        booking: await tx.request.create({
          data: { ...toData(input, slot), ...decision, authorUtorid: user.utorid },
          include: bookingInclude,
        }),
      };
    });
    void announce(booking, approvers);
    return toView(booking, user);
  },

  /** Changes a booking and sends it back for review, giving up any slot it held. */
  update: async (user: User, id: string, input: BookingInput) => {
    const slot = toSlot(input.startDate, input.hours);
    assertAllowed(slot);
    const { authorUtorid } = await findOwn(id, user);
    const { booking, approvers } = await inTransaction(async (tx) => {
      const current = await lockBooking(tx, id, input.roomName);
      const room = await lockRoom(tx, input.roomName);
      if (current.status === RequestStatus.cancelled || current.startDate <= new Date()) {
        throw new HttpError(409, 'This booking can no longer be changed.');
      }
      // Keeping a booking in the group it is already in is fine, even for an admin outside the group.
      if (input.groupId && input.groupId !== current.groupId) {
        await assertInGroup(tx, user, input.groupId);
      }
      await assertBookable(tx, authorUtorid, room, input, slot, id);
      const decision = (await needsReview(tx, room, user, slot, id))
        ? UNDECIDED
        : approvedBy(user, await getApprovedStatus(tx, room, authorUtorid));
      // Undoing an approval only brings back requests it declined at the time it was for.
      await tx.request.updateMany({ where: { displacedById: id }, data: { displacedById: null } });
      return {
        approvers: room.approvers,
        booking: await tx.request.update({
          where: { id },
          data: { ...toData(input, slot), ...decision, reminderSentAt: null },
          include: bookingInclude,
        }),
      };
    });
    void tellWhoIsNext(booking, approvers);
    return toView(booking, user);
  },

  cancel: async (user: User, id: string) => {
    await findOwn(id, user);
    const booking = await inTransaction(async (tx) => {
      const current = await lockBooking(tx, id);
      if (!OPEN.includes(current.status) || current.endDate <= new Date()) {
        throw new HttpError(409, 'This booking can no longer be cancelled.');
      }
      await tx.request.update({ where: { id }, data: { status: RequestStatus.cancelled } });
      return current;
    });
    void notify('BOOKING_STATUS_CHANGED', [booking.author], messages.cancelled(booking, user.name));
  },
};
