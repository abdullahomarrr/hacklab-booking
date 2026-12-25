import { AccountRole, GroupRole, Theme } from '@prisma/client';
import { z } from 'zod';
import {
  DESCRIPTION_LENGTH,
  GROUP_NAME_LENGTH,
  MAX_HOURS,
  NAME_LENGTH,
  NOTE_LENGTH,
  TITLE_LENGTH,
} from '../config/bookingRules';
import { CHANNELS, EVENTS } from '../notifications/events';

/** Characters that are invisible or reorder text. Line breaks, tabs and the joiners inside emoji are fine. */
const HIDDEN =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u115F\u1160\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\u2800\u3164\uFEFF\uFFA0]/g;
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

const text = (label: string, max: number) =>
  z
    .string({ required_error: `${label} is missing.`, invalid_type_error: `${label} must be text.` })
    .transform((value) => value.replace(HIDDEN, '').trim())
    .pipe(z.string().max(max, `${label} can be at most ${max} characters.`));

const requiredText = (label: string, max: number) =>
  text(label, max).refine((value) => VISIBLE.test(value), `${label} cannot be empty.`);

/** Text on one line, so nobody can fake extra lines in lists and emails. */
const line = (label: string, max: number) => requiredText(label, max).transform((value) => value.replace(/\s+/g, ' '));

const wholeNumber = (label: string, min: number, max: number) =>
  z
    .number({ required_error: `${label} is missing.`, invalid_type_error: `${label} must be a number.` })
    .int(`${label} must be a whole number.`)
    .min(min, `${label} must be at least ${min}.`)
    .max(max, `${label} can be at most ${max}.`);

const choice = <T extends z.EnumLike>(values: T) =>
  z.nativeEnum(values, { errorMap: () => ({ message: 'That is not one of the choices.' }) });

const date = z.string().datetime({ offset: true, message: 'That is not a valid time.' }).pipe(z.coerce.date());

export const uuid = z.string().uuid('That link is not valid.');
export const utorid = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]{1,20}$/, 'That is not a valid UTORid.');

const ROOM_NUMBER = /^[A-Z0-9][A-Z0-9-]{1,14}$/;

export const booking = z.object({
  roomName: z.string({ required_error: 'Pick a room.' }).max(20),
  startDate: date,
  hours: wholeNumber('The length', 1, MAX_HOURS),
  title: line('The title', TITLE_LENGTH),
  description: requiredText('What it is for', DESCRIPTION_LENGTH),
  people: wholeNumber('The number of people', 1, 1000),
  groupId: uuid.nullable(),
  acceptsRules: z.literal(true, { errorMap: () => ({ message: 'Please agree to the room rules first.' }) }),
});
export type BookingInput = z.infer<typeof booking>;

/** Which version of a request the approver was looking at. */
const version = z.string({ required_error: 'Open the request before you decide.' }).max(64);
export const approval = z.object({ version, note: text('The note', NOTE_LENGTH).optional() });
export type Approval = z.infer<typeof approval>;
export const refusal = z.object({ version, reason: requiredText('The reason', NOTE_LENGTH) });
export type Refusal = z.infer<typeof refusal>;

export const schedule = z.object({ from: date, to: date });

export const groupName = z.object({ name: line('The group name', GROUP_NAME_LENGTH) });
export const groupRole = z.object({ role: choice(GroupRole) });
export const invite = z.object({
  invitee: z.string({ required_error: 'Enter a UTORid or email.' }).trim().toLowerCase().max(100),
});

export const settings = z
  .object({
    name: line('Your name', NAME_LENGTH),
    theme: choice(Theme),
    webhooks: z.record(z.enum(EVENTS), z.array(z.enum(CHANNELS)).max(CHANNELS.length)),
    discordWebhook: z.string().trim().max(300).nullable(),
    slackWebhook: z.string().trim().max(300).nullable(),
  })
  .partial();
export type SettingsInput = z.infer<typeof settings>;

export const accountRole = z.object({ role: choice(AccountRole) });
export const peopleSearch = z.object({ search: z.string().trim().max(60).default('') });

const roomSettings = z.object({
  friendlyName: line('The room name', 40),
  building: text('The building', 40),
  capacity: wholeNumber('The number of seats', 1, 1000),
  requestLimit: wholeNumber('The request limit', 1, 100),
  needTCardAccess: z.boolean(),
  description: text('The description', 200),
  roomRules: text('The rules', 1000),
  approvers: z.array(utorid).max(50),
});
export const roomUpdate = roomSettings.partial();
export const newRoom = roomSettings.extend({
  roomName: z
    .string({ required_error: 'Enter a room number.' })
    .trim()
    .toUpperCase()
    .regex(ROOM_NUMBER, 'Room numbers use letters, digits and dashes, like DH2014.'),
});
export type RoomInput = z.infer<typeof newRoom>;
export type RoomUpdate = z.infer<typeof roomUpdate>;
