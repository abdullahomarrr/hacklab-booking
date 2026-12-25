import type { Slot } from '../models/slots';
import { formatRange } from '../common/time';

/** What a notification says, before it is dressed up for email, Slack or Discord. */
export interface Message {
  subject: string;
  lines: string[];
  link?: { label: string; path: string };
}

interface BookingFacts {
  id: string;
  title: string;
  description: string;
  people: number;
  startDate: Date;
  endDate: Date;
  room: { roomName: string; friendlyName: string };
  author: { name: string };
  group: { name: string } | null;
}

type RoomFacts = BookingFacts['room'];

const place = (room: RoomFacts) => `${room.friendlyName} (${room.roomName})`;
const when = ({ startDate, endDate }: Slot) => formatRange(startDate, endDate);
const summary = (booking: BookingFacts) => `“${booking.title}”, ${when(booking)}, ${place(booking.room)}`;
const seeBookings = { label: 'See your bookings', path: '/bookings' };

export const approvalRequested = (booking: BookingFacts): Message => ({
  subject: `${booking.author.name} would like to book ${booking.room.friendlyName}`,
  lines: [
    summary(booking),
    `${booking.people} ${booking.people === 1 ? 'person' : 'people'}, booked as ${booking.group?.name ?? booking.author.name}.`,
    booking.description,
  ],
  link: { label: 'Review the request', path: `/approve/${booking.id}` },
});

export const approved = (booking: BookingFacts, note?: string | null, needsTCard = false): Message => ({
  subject: `Approved: ${booking.title}`,
  lines: [
    `You have the room. ${summary(booking)}.`,
    ...(needsTCard ? ['Your TCard cannot open this room yet. We have asked the TCard office to add access.'] : []),
    ...(note ? [`Note from the approver: ${note}`] : []),
  ],
  link: seeBookings,
});

export const declined = (booking: BookingFacts, reason: string, suggestion: Slot | null): Message => ({
  subject: `Declined: ${booking.title}`,
  lines: [
    `Your request was declined. ${summary(booking)}.`,
    `Reason: ${reason}`,
    ...(suggestion ? [`The nearest free time is ${when(suggestion)}.`] : []),
  ],
  link: { label: 'Pick another time', path: '/bookings?tab=action' },
});

export const reopened = (booking: BookingFacts): Message => ({
  subject: `Back in review: ${booking.title}`,
  lines: [`The last decision was undone, so your request is waiting for review again. ${summary(booking)}.`],
  link: seeBookings,
});

export const cancelled = (booking: BookingFacts, by: string): Message => ({
  subject: `Cancelled: ${booking.title}`,
  lines: [`${by} cancelled this booking. ${summary(booking)}.`],
  link: seeBookings,
});

export const groupBooked = (booking: BookingFacts, isApproved: boolean): Message => ({
  subject: `${booking.author.name} booked for ${booking.group?.name}`,
  lines: [`${summary(booking)}.`, isApproved ? 'The room is yours.' : 'It is waiting for an approver.'],
  link: seeBookings,
});

export const reminder = (booking: BookingFacts): Message => ({
  subject: `Starting soon: ${booking.title}`,
  lines: [`Your booking starts within the hour. ${summary(booking)}.`],
  link: seeBookings,
});

export const invited = (group: string, by: string): Message => ({
  subject: `${by} invited you to ${group}`,
  lines: [`Join ${group} to book rooms together and see the group’s bookings.`],
  link: { label: 'See the invite', path: '/groups' },
});

export const accessRequested = (person: string, room: RoomFacts): Message => ({
  subject: `${person} needs TCard access to ${room.roomName}`,
  lines: [`${person} has an approved booking for ${place(room)}, but their TCard cannot open it yet.`],
  link: { label: 'Give access', path: '/admin' },
});

export const accessChanged = (room: RoomFacts, hasAccess: boolean): Message => ({
  subject: hasAccess ? `Your TCard now opens ${room.roomName}` : `Your TCard no longer opens ${room.roomName}`,
  lines: [
    hasAccess
      ? `You can now get into ${place(room)} with your TCard.`
      : `Your TCard access to ${place(room)} was removed. Ask the TCard office if this is a mistake.`,
  ],
});

export const webhookTest: Message = {
  subject: 'Hacklab Booking is connected',
  lines: ['Updates you have turned on will show up here.'],
};
