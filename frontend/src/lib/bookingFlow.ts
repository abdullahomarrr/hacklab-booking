import { Booking, Slot } from '../api/types';
import { DEFAULT_HOURS, MAX_HOURS } from './bookingRules';
import { slotHours } from './time';

/** What travels in the address between the booking steps, so going back or refreshing loses nothing. */
export interface BookingChoice {
    room?: string;
    day?: string;
    start?: string; // ISO date and time
    hours?: number;
    group?: string;
    change?: string; // the booking being changed, instead of making a new one
}

const toQuery = (choice: BookingChoice): string => {
    const entries = Object.entries(choice).filter(([, value]) => value !== undefined);
    return entries.length > 0 ? `?${new URLSearchParams(entries.map(([key, value]) => [key, String(value)]))}` : '';
};

export const bookPath = (choice: BookingChoice = {}): string => `/book${toQuery(choice)}`;
export const detailsPath = (choice: BookingChoice): string => `/book/details${toQuery(choice)}`;

export const readChoice = (params: URLSearchParams): BookingChoice => {
    const get = (key: string) => params.get(key) ?? undefined;
    const hours = Number(get('hours'));
    return {
        room: get('room'),
        day: get('day'),
        start: get('start'),
        hours: Number.isInteger(hours) && hours >= 1 && hours <= MAX_HOURS ? hours : DEFAULT_HOURS,
        group: get('group'),
        change: get('change'),
    };
};

/** Opens the details step for an existing booking, moved to another time. */
export const moveTo = (booking: Booking, slot: Slot): string => {
    const [from, to] = slotHours(slot);
    return detailsPath({ room: booking.room.roomName, start: slot.startDate, hours: to - from, change: booking.id });
};

export interface Draft {
    title: string;
    description: string;
    people: number;
    groupId: string | null;
    linkedGroup?: string; // the group whose Book button started this
}

const draftKey = (change?: string) => `hacklab-draft-${change ?? 'new'}`;

/** What someone typed so far, kept for this tab only. */
export const loadDraft = (change?: string): Draft | null => {
    try {
        return JSON.parse(sessionStorage.getItem(draftKey(change)) ?? 'null');
    } catch {
        return null;
    }
};

export const saveDraft = (draft: Draft, change?: string) =>
    sessionStorage.setItem(draftKey(change), JSON.stringify(draft));

export const clearDraft = (change?: string) => sessionStorage.removeItem(draftKey(change));
