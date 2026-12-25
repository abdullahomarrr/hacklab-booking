import { AccountRole, Prisma, RequestStatus, User } from '@prisma/client';
import { isUofTEmail, isUTORid } from 'is-utorid';
import { SettingsInput } from '../api/schemas';
import db, { escapeWildcards, inTransaction, isDuplicate } from '../common/db';
import HttpError from '../common/httpError';
import { toText } from '../notifications';
import { withDefaults } from '../notifications/events';
import { webhookTest } from '../notifications/messages';
import { isWebhookUrl, sendWebhook, WebhookApp } from '../notifications/webhooks';
import activityModel from './activityModel';
import reviewsModel from './reviewsModel';

const PEOPLE_PER_PAGE = 50;
const ROLE_NAMES: Record<AccountRole, string> = {
  student: 'a student',
  approver: 'an approver',
  tcard: 'part of the TCard office',
  admin: 'an admin',
};

/** Webhook URLs are secrets: the browser only learns that one is saved, not what it is. */
const mask = (url: string | null) => url && url.replace(/(webhooks|services)\/.*$/, '$1/••••••••');

const assertWebhook = (app: WebhookApp, url: string | null | undefined) => {
  if (url && !isWebhookUrl(app, url)) {
    throw new HttpError(400, `That is not a ${app === 'slack' ? 'Slack' : 'Discord'} webhook URL.`);
  }
};

interface Identity {
  utorid: string;
  email: string;
  name: string;
}

const createAccount = async ({ utorid, email, name }: Identity): Promise<User> => {
  try {
    return await db.user.create({ data: { utorid, email, name: name || email.split('@')[0], webhooks: {} } });
  } catch (error) {
    // Two requests from the same first visit can both get here; the other one made the account.
    const existing = isDuplicate(error) && (await db.user.findUnique({ where: { utorid } }));
    if (existing) {
      return existing;
    }
    throw isDuplicate(error) ? new HttpError(409, 'That email belongs to another account.') : error;
  }
};

export default {
  /** Finds or creates the account for a UofT identity, and keeps its email and name up to date. */
  signIn: async (identity: Identity): Promise<User> => {
    if (!isUTORid(identity.utorid) || !isUofTEmail(identity.email)) {
      throw new HttpError(401, 'Please sign in with your UofT account.');
    }
    const user = await db.user.findUnique({ where: { utorid: identity.utorid } });
    if (!user) {
      return createAccount(identity);
    }
    const name = user.nameEdited || !identity.name ? user.name : identity.name;
    if (user.email === identity.email && user.name === name) {
      return user;
    }
    try {
      return await db.user.update({ where: { utorid: user.utorid }, data: { email: identity.email, name } });
    } catch (error) {
      throw isDuplicate(error) ? new HttpError(409, 'That email belongs to another account.') : error;
    }
  },

  getProfile: async ({ utorid }: User) => {
    const user = await db.user.findUniqueOrThrow({
      where: { utorid },
      include: { roomAccess: { select: { roomName: true } }, roomApprover: { select: { roomName: true } } },
    });
    return {
      utorid,
      email: user.email,
      name: user.name,
      role: user.role,
      theme: user.theme,
      webhooks: withDefaults(user.webhooks),
      discordWebhook: mask(user.discordWebhook),
      slackWebhook: mask(user.slackWebhook),
      roomAccess: user.roomAccess.map((room) => room.roomName),
      approves: user.roomApprover.map((room) => room.roomName),
      waitingForReview: await reviewsModel.count(user),
    };
  },

  updateSettings: async (user: User, settings: SettingsInput) => {
    const { name, theme, webhooks, discordWebhook, slackWebhook } = settings;
    assertWebhook('discord', discordWebhook);
    assertWebhook('slack', slackWebhook);
    await db.user.update({
      where: { utorid: user.utorid },
      data: {
        name,
        nameEdited: name !== undefined && name !== user.name ? true : undefined,
        theme,
        webhooks: webhooks && { ...withDefaults(user.webhooks), ...webhooks },
        discordWebhook: discordWebhook === '' ? null : discordWebhook,
        slackWebhook: slackWebhook === '' ? null : slackWebhook,
      },
    });
  },

  testWebhook: async (user: User, app: WebhookApp) => {
    const url = app === 'slack' ? user.slackWebhook : user.discordWebhook;
    if (!url) {
      throw new HttpError(400, 'Save a webhook URL first.');
    }
    try {
      await sendWebhook(app, url, toText(webhookTest));
    } catch {
      throw new HttpError(502, 'The message did not go through. Please check the webhook URL.');
    }
  },

  /** People matching the search, with anyone waiting for TCard access first. */
  listPeople: async (search: string) => {
    const contains = { contains: escapeWildcards(search), mode: Prisma.QueryMode.insensitive };
    const matches: Prisma.UserWhereInput = { OR: [{ name: contains }, { utorid: contains }, { email: contains }] };
    const waiting = { status: RequestStatus.needTCard, endDate: { gt: new Date() } };
    const query = {
      include: {
        roomApprover: { select: { roomName: true } },
        roomAccess: { select: { roomName: true } },
        requests: { where: waiting, select: { roomName: true }, distinct: ['roomName'] },
      },
      orderBy: [{ role: 'desc' }, { name: 'asc' }],
      take: PEOPLE_PER_PAGE,
    } satisfies Prisma.UserFindManyArgs;

    const people = [
      ...(await db.user.findMany({ ...query, where: { ...matches, requests: { some: waiting } } })),
      ...(await db.user.findMany({ ...query, where: { ...matches, requests: { none: waiting } } })),
    ];
    return people.slice(0, PEOPLE_PER_PAGE).map((person) => ({
      utorid: person.utorid,
      name: person.name,
      email: person.email,
      role: person.role,
      approves: person.roomApprover.map((room) => room.roomName),
      roomAccess: person.roomAccess.map((room) => room.roomName),
      waitingForAccess: person.requests.map((request) => request.roomName),
    }));
  },

  changeRole: async (admin: User, utorid: string, role: AccountRole) => {
    if (utorid === admin.utorid) {
      throw new HttpError(400, 'You cannot change your own role. Ask another admin.');
    }
    const canApprove = role === AccountRole.approver || role === AccountRole.admin;
    await inTransaction(async (tx) => {
      // With every admin locked, two of them cannot demote each other at the same moment and leave none.
      await tx.$queryRaw`
        SELECT 1 FROM "User" WHERE "role" = 'admin' OR "utorid" = ${utorid} ORDER BY "utorid" FOR UPDATE`;
      const { role: ownRole } = await tx.user.findUniqueOrThrow({ where: { utorid: admin.utorid } });
      if (ownRole !== AccountRole.admin) {
        throw new HttpError(403, 'You are not an admin anymore.');
      }
      const person = await tx.user.findUnique({ where: { utorid } });
      if (!person) {
        throw new HttpError(404, 'That person does not exist.');
      }
      if (person.role === role) {
        return;
      }
      await tx.user.update({
        where: { utorid },
        data: { role, roomApprover: canApprove ? undefined : { set: [] } },
      });
      await activityModel.record(admin, `made ${person.name} ${ROLE_NAMES[role]}`, tx);
    });
  },
};
