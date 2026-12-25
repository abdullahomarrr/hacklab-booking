export const CHANNELS = ['email', 'slack', 'discord'] as const;
export type Channel = (typeof CHANNELS)[number];

export const EVENTS = [
  'BOOKING_APPROVAL_REQUESTED',
  'BOOKING_STATUS_CHANGED',
  'BOOKING_REMINDER',
  'GROUP_BOOKING_CREATED',
  'USER_INVITED_TO_GROUP',
  'ROOM_ACCESS_REQUESTED',
  'ROOM_ACCESS_CHANGED',
] as const;
export type EventName = (typeof EVENTS)[number];

/** Which channels a user hears about each event on. */
type ChannelChoices = Partial<Record<EventName, Channel[]>>;

const DEFAULT_CHANNELS: Channel[] = ['email'];

/** Fills in the events the user has not chosen channels for, and drops ones that no longer exist. */
export const withDefaults = (choices: unknown): Record<EventName, Channel[]> =>
  Object.fromEntries(
    EVENTS.map((event) => [event, (choices as ChannelChoices | null)?.[event] ?? DEFAULT_CHANNELS]),
  ) as Record<EventName, Channel[]>;
