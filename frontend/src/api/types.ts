/** What the backend sends. Dates arrive as ISO strings. */

export type Role = 'student' | 'approver' | 'tcard' | 'admin';
export type Theme = 'system' | 'light' | 'dark';
export type BookingStatus = 'pending' | 'denied' | 'cancelled' | 'needTCard' | 'completed';
type GroupRole = 'manager' | 'member';

export const CHANNELS = ['email', 'slack', 'discord'] as const;
export type Channel = (typeof CHANNELS)[number];
export type WebhookApp = 'slack' | 'discord';

export type EventName =
    | 'BOOKING_APPROVAL_REQUESTED'
    | 'BOOKING_STATUS_CHANGED'
    | 'BOOKING_REMINDER'
    | 'GROUP_BOOKING_CREATED'
    | 'USER_INVITED_TO_GROUP'
    | 'ROOM_ACCESS_REQUESTED'
    | 'ROOM_ACCESS_CHANGED';

export interface Slot {
    startDate: string;
    endDate: string;
}

export interface Person {
    utorid: string;
    name: string;
}

export interface Profile extends Person {
    email: string;
    role: Role;
    theme: Theme;
    webhooks: Record<EventName, Channel[]>;
    discordWebhook: string | null;
    slackWebhook: string | null;
    roomAccess: string[];
    approves: string[];
    waitingForReview: number;
}

export interface Room {
    roomName: string;
    friendlyName: string;
    building: string | null;
    capacity: number | null;
    requestLimit: number;
    needTCardAccess: boolean;
    description: string | null;
    roomRules: string | null;
    approvers: Person[];
    waiting: number;
}

export interface ScheduleItem extends Slot {
    id: string;
    isApproved: boolean;
    isMine: boolean;
    title: string | null;
}

export interface Booking extends Slot {
    id: string;
    title: string;
    description: string | null;
    people: number;
    status: BookingStatus;
    createdAt: string;
    room: { roomName: string; friendlyName: string; building: string | null };
    group: { id: string; name: string; size: number } | null;
    author: Person;
    canManage: boolean;
    decidedBy: string | null;
    reason: string | null;
    suggestion: Slot | null;
}

export interface GroupMember extends Person {
    email: string | null;
    role: GroupRole;
    joinedAt: string | null;
    bookings: number;
}

export interface GroupBooking extends Slot {
    id: string;
    title: string;
    status: BookingStatus;
    author: Person;
}

export interface Group {
    id: string;
    name: string;
    role: GroupRole | 'invited';
    createdAt: string | null;
    joinedAt: string | null;
    invitedBy: string | null;
    size: number;
    members: GroupMember[];
    invites: { id: string; invitee: string; createdAt: string }[];
    term: { bookings: number; hours: number };
    upcoming: GroupBooking[];
    past: GroupBooking[];
}

interface ReviewBlock extends Slot {
    id: string;
    title: string;
    author: string;
}

export interface Review extends Slot {
    id: string;
    version: string; // sent along with a decision, which fails when the request has changed since
    title: string;
    description: string;
    people: number;
    status: BookingStatus;
    createdAt: string;
    reason: string | null;
    decidedBy: string | null;
    canUndo: boolean;
    room: { roomName: string; friendlyName: string; capacity: number | null };
    group: { name: string } | null;
    author: { name: string; pastBookings: number; pastDeclined: number };
    needsTCard: boolean;
    booked: ReviewBlock[];
    clashes: ReviewBlock[];
}

export interface AdminPerson extends Person {
    email: string;
    role: Role;
    approves: string[];
    roomAccess: string[];
    waitingForAccess: string[];
}

export interface ActivityEntry {
    id: string;
    actorName: string;
    summary: string;
    createdAt: string;
}
