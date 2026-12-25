import { AccountRole, GroupRole, Prisma, RequestStatus, User } from '@prisma/client';
import dayjs from 'dayjs';
import { isUofTEmail } from 'is-utorid';
import db, { escapeWildcards, inTransaction, isDuplicate } from '../common/db';
import HttpError from '../common/httpError';
import { termStart } from '../common/time';
import { MAX_GROUP_INVITES } from '../config/bookingRules';
import { emailMessage, notify } from '../notifications';
import * as messages from '../notifications/messages';
import activityModel from './activityModel';
import { bookingInclude } from './requestsModel';
import { APPROVED, lockRooms, OPEN } from './slots';

const PREVIEW_MEMBERS = 3;
const PAST_BOOKINGS = 3;

const groupInclude = {
  members: { include: { user: true }, orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }] },
  invites: { include: { invitedBy: true }, orderBy: { createdAt: 'asc' } },
  requests: { include: { author: true }, orderBy: { startDate: 'asc' } },
} satisfies Prisma.GroupInclude;

type FullGroup = Prisma.GroupGetPayload<{ include: typeof groupInclude }>;

/** An invite may have been addressed to someone's UTORid or to their email. */
const aliases = (user: Pick<User, 'utorid' | 'email'>) => [user.utorid.toLowerCase(), user.email.toLowerCase()];

const toBooking = (request: FullGroup['requests'][number]) => ({
  id: request.id,
  title: request.title,
  startDate: request.startDate,
  endDate: request.endDate,
  status: request.status,
  author: { utorid: request.author.utorid, name: request.author.name },
});

const toView = (group: FullGroup, user: User) => {
  const now = new Date();
  const me = group.members.find((member) => member.utorid === user.utorid);
  const invite = group.invites.find(({ invitee }) => aliases(user).includes(invitee));
  const isManager = me?.role === GroupRole.manager;

  // Someone who has only been invited sees a preview: a few names, and bookings everyone can see anyway.
  const visible = me ? group.requests : group.requests.filter((request) => APPROVED.includes(request.status));
  const members = me ? group.members : group.members.slice(0, PREVIEW_MEMBERS);
  const thisTerm = group.requests.filter(
    (request) => APPROVED.includes(request.status) && request.startDate >= termStart(),
  );

  return {
    id: group.id,
    name: group.name,
    role: me?.role ?? ('invited' as const),
    createdAt: group.createdAt,
    joinedAt: me?.joinedAt ?? null,
    invitedBy: me ? null : (invite?.invitedBy?.name ?? null),
    size: group.members.length,
    members: members.map(({ user: person, role, joinedAt }) => ({
      utorid: person.utorid,
      name: person.name,
      email: me ? person.email : null,
      role,
      joinedAt,
      bookings: thisTerm.filter((request) => request.authorUtorid === person.utorid).length,
    })),
    invites: isManager ? group.invites.map(({ id, invitee, createdAt }) => ({ id, invitee, createdAt })) : [],
    term: {
      bookings: thisTerm.length,
      hours: thisTerm.reduce((sum, request) => sum + dayjs(request.endDate).diff(request.startDate, 'hour'), 0),
    },
    upcoming: visible.filter((request) => request.endDate > now && OPEN.includes(request.status)).map(toBooking),
    past: visible
      .filter((request) => request.endDate <= now && request.status !== RequestStatus.cancelled)
      .slice(-PAST_BOOKINGS)
      .reverse()
      .map(toBooking),
  };
};

const find = async (client: Prisma.TransactionClient, id: string) => {
  const group = await client.group.findUnique({ where: { id }, include: { members: { include: { user: true } } } });
  if (!group) {
    throw new HttpError(404, 'That group does not exist.');
  }
  return group;
};

/** Fetches a group the user may manage. People outside the group are not told that it exists. */
const findManaged = async (client: Prisma.TransactionClient, id: string, user: User) => {
  const group = await find(client, id);
  const me = group.members.find((member) => member.utorid === user.utorid);
  if (user.role !== AccountRole.admin && !me) {
    throw new HttpError(404, 'That group does not exist.');
  }
  if (user.role !== AccountRole.admin && me?.role !== GroupRole.manager) {
    throw new HttpError(403, 'Only managers of the group can do that.');
  }
  return group;
};

/** Changes who is in a group with the group locked, so its last two managers cannot both leave at once. */
const changeMembers = <T>(id: string, action: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> =>
  inTransaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Group" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return action(tx);
  });

const assertNotLastManager = (group: Awaited<ReturnType<typeof find>>, utorid: string) => {
  const managers = group.members.filter((member) => member.role === GroupRole.manager);
  if (managers.length === 1 && managers[0].utorid === utorid) {
    throw new HttpError(409, 'A group needs a manager. Make someone else a manager first, or delete the group.');
  }
};

const equalsText = (text: string) => ({ equals: escapeWildcards(text), mode: Prisma.QueryMode.insensitive });

const assertNameFree = async (name: string, ignoreId?: string) => {
  const taken = await db.group.count({
    where: { name: equalsText(name), id: { not: ignoreId } },
  });
  if (taken > 0) {
    throw new HttpError(409, 'Another group already has that name.');
  }
};

/** Two people can still pick the same name at the same moment, in which case the database refuses the second. */
const refuseTakenName = (error: unknown): never => {
  throw isDuplicate(error) ? new HttpError(409, 'Another group already has that name.') : error;
};

const findPerson = (invitee: string) =>
  db.user.findFirst({ where: { OR: [{ utorid: invitee }, { email: equalsText(invitee) }] } });

/** Tells someone about an invite. Returns false when all we have is the UTORid of someone who never signed in. */
const sendInvite = async (group: string, by: User, invitee: string): Promise<boolean> => {
  const message = messages.invited(group, by.name);
  const person = await findPerson(invitee);
  if (person) {
    void notify('USER_INVITED_TO_GROUP', [person], message);
  } else if (invitee.includes('@')) {
    void emailMessage(invitee, message).catch(() => undefined);
  }
  return !!person || invitee.includes('@');
};

export default {
  /** The groups the user is in, followed by the ones they are invited to. */
  list: async (user: User) => {
    const include = {
      ...groupInclude,
      requests: { ...groupInclude.requests, where: { endDate: { gt: dayjs().subtract(1, 'year').toDate() } } },
    };
    const joined = await db.group.findMany({
      where: { members: { some: { utorid: user.utorid } } },
      include,
      orderBy: { name: 'asc' },
    });
    const invited = await db.group.findMany({
      where: { invites: { some: { invitee: { in: aliases(user) } } }, members: { none: { utorid: user.utorid } } },
      include,
      orderBy: { name: 'asc' },
    });
    return [...joined, ...invited].map((group) => toView(group, user));
  },

  create: async (user: User, name: string) => {
    await assertNameFree(name);
    const group = await db.group
      .create({ data: { name, members: { create: { utorid: user.utorid, role: GroupRole.manager } } } })
      .catch(refuseTakenName);
    await activityModel.record(user, `created the group ${name}`);
    return { id: group.id };
  },

  rename: async (user: User, id: string, name: string) => {
    await findManaged(db, id, user);
    await assertNameFree(name, id);
    await db.group.update({ where: { id }, data: { name } }).catch(refuseTakenName);
  },

  /** Deletes a group and cancels what it still had booked. Past bookings stay with whoever made them. */
  remove: async (user: User, id: string) => {
    const { name, cancelled } = await inTransaction(async (tx) => {
      // The group can have bookings in any room, and nobody may add or approve one halfway through.
      const rooms = await tx.room.findMany({ select: { roomName: true } });
      await lockRooms(
        tx,
        rooms.map((room) => room.roomName),
      );
      const group = await findManaged(tx, id, user);
      const upcoming = await tx.request.findMany({
        where: { groupId: id, status: { in: OPEN }, endDate: { gt: new Date() } },
        include: bookingInclude,
      });
      await tx.request.updateMany({
        where: { id: { in: upcoming.map((request) => request.id) } },
        data: { status: RequestStatus.cancelled },
      });
      await tx.group.delete({ where: { id } });
      return { name: group.name, cancelled: upcoming };
    });
    await activityModel.record(user, `deleted the group ${name}`);
    void Promise.all(
      cancelled.map((booking) =>
        notify('BOOKING_STATUS_CHANGED', [booking.author], messages.cancelled(booking, user.name)),
      ),
    );
  },

  invite: async (user: User, id: string, invitee: string) => {
    if (!/^[a-z0-9]{1,8}$/.test(invitee) && !isUofTEmail(invitee)) {
      throw new HttpError(400, 'Enter a UTORid or a UofT email.');
    }
    const person = await findPerson(invitee);
    const names = person ? aliases(person) : [invitee];
    const group = await changeMembers(id, async (tx) => {
      const found = await findManaged(tx, id, user);
      if (person && found.members.some((member) => member.utorid === person.utorid)) {
        throw new HttpError(409, `${person.name} is already in this group.`);
      }
      const invites = await tx.groupInvite.findMany({ where: { groupId: id } });
      if (invites.some((invite) => names.includes(invite.invitee))) {
        throw new HttpError(409, `${person?.name ?? invitee} is already invited.`);
      }
      if (invites.length >= MAX_GROUP_INVITES) {
        throw new HttpError(429, 'This group has too many open invites. Remove some first.');
      }
      await tx.groupInvite.create({ data: { groupId: id, invitee: names[0], invitedByUtorid: user.utorid } });
      return found;
    });
    return { name: person?.name ?? invitee, wasTold: await sendInvite(group.name, user, invitee) };
  },

  resendInvite: async (user: User, id: string, inviteId: string) => {
    const group = await findManaged(db, id, user);
    const invite = await db.groupInvite.findFirst({ where: { id: inviteId, groupId: id } });
    if (!invite) {
      throw new HttpError(404, 'That invite is gone. They may have already answered it.');
    }
    return { name: invite.invitee, wasTold: await sendInvite(group.name, user, invite.invitee) };
  },

  withdrawInvite: async (user: User, id: string, inviteId: string) => {
    await findManaged(db, id, user);
    await db.groupInvite.deleteMany({ where: { id: inviteId, groupId: id } });
  },

  join: (user: User, id: string) =>
    changeMembers(id, async (tx) => {
      const { count } = await tx.groupInvite.deleteMany({ where: { groupId: id, invitee: { in: aliases(user) } } });
      if (count === 0) {
        throw new HttpError(404, 'That invite is no longer open.');
      }
      await tx.groupMember.createMany({ data: { groupId: id, utorid: user.utorid }, skipDuplicates: true });
    }),

  declineInvite: async (user: User, id: string) => {
    await db.groupInvite.deleteMany({ where: { groupId: id, invitee: { in: aliases(user) } } });
  },

  changeRole: (user: User, id: string, utorid: string, role: GroupRole) =>
    changeMembers(id, async (tx) => {
      const group = await findManaged(tx, id, user);
      if (!group.members.some((member) => member.utorid === utorid)) {
        throw new HttpError(404, 'That person is not in this group.');
      }
      if (role === GroupRole.member) {
        assertNotLastManager(group, utorid);
      }
      await tx.groupMember.update({ where: { groupId_utorid: { groupId: id, utorid } }, data: { role } });
    }),

  /** Removes someone from a group. Anyone can remove themselves. */
  removeMember: (user: User, id: string, utorid: string) =>
    changeMembers(id, async (tx) => {
      const group = utorid === user.utorid ? await find(tx, id) : await findManaged(tx, id, user);
      if (!group.members.some((member) => member.utorid === utorid)) {
        throw new HttpError(404, 'That person is not in this group.');
      }
      assertNotLastManager(group, utorid);
      await tx.groupMember.delete({ where: { groupId_utorid: { groupId: id, utorid } } });
    }),
};
