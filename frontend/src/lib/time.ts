import dayjs, { Dayjs } from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { Slot } from '../api/types';
import { CLOSE_HOUR, TIME_ZONE } from './bookingRules';

dayjs.extend(utc);
dayjs.extend(timezone);

/**
 * Rooms run on Toronto time, whatever the visitor's own clock says. A `Day` is a date there, like "2027-01-11".
 * Its format sorts correctly, so days can be compared with < and >.
 */
export type Day = string;

const DAY = 'YYYY-MM-DD';

export const inToronto = (date: Date | string = new Date()): Dayjs => dayjs(date).tz(TIME_ZONE);

export const today = (): Day => inToronto().format(DAY);
export const dayOf = (date: Date | string): Day => inToronto(date).format(DAY);
export const hourOf = (date: Date | string): number => inToronto(date).hour();

/** When a slot ends as an hour of the day it starts on, so midnight is 24 and not 0. */
export const endHourOf = ({ startDate, endDate }: Slot): number =>
    hourOf(startDate) + dayjs(endDate).diff(startDate, 'hour');

export const addDays = (day: Day, count: number): Day => dayjs(day).add(count, 'day').format(DAY);
export const formatDay = (day: Day, format: string): string => dayjs(day).format(format);
export const isWeekend = (day: Day): boolean => [0, 6].includes(dayjs(day).day());

/** The moment a clock in Toronto shows `hour` on that day. */
export const atHour = (day: Day, hour: number): Date =>
    dayjs.tz(`${day}T${String(hour).padStart(2, '0')}:00:00`, TIME_ZONE).toDate();

export const isDay = (text: string | null): text is Day =>
    !!text && dayjs(text).isValid() && dayjs(text).format(DAY) === text;

/** The day itself, or the Monday after it when it falls on a weekend. */
export const toWeekday = (day: Day): Day => (isWeekend(day) ? toWeekday(addDays(day, 1)) : day);

/** The first day with hours left to book: today until the last hour starts, then the next weekday. */
export const nextOpenDay = (): Day => {
    const now = inToronto();
    return toWeekday(now.hour() >= CLOSE_HOUR - 1 ? addDays(today(), 1) : today());
};

const half = (hour: number) => (hour % 24 < 12 ? 'AM' : 'PM');
const twelve = (hour: number) => hour % 12 || 12;

/** "4 PM" */
export const formatHour = (hour: number): string => `${twelve(hour)} ${half(hour)}`;

/** "4 – 6 PM", or "10 AM – 12 PM" when the range crosses noon. */
export const formatHours = (from: number, to: number): string =>
    `${half(from) === half(to) ? twelve(from) : formatHour(from)} – ${formatHour(to)}`;

/** "4:00 – 6:00 PM" */
export const formatClock = (from: number, to: number): string =>
    `${twelve(from)}:00${half(from) === half(to) ? '' : ` ${half(from)}`} – ${twelve(to)}:00 ${half(to)}`;

export const slotHours = (slot: Slot): [from: number, to: number] => [hourOf(slot.startDate), endHourOf(slot)];

export const isPast = (date: string): boolean => new Date(date) <= new Date();

/** "today", "yesterday", "3 days ago" or "Jan 5" */
export const formatAgo = (date: string): string => {
    const days = dayjs(today()).diff(dayOf(date), 'day');
    if (days < 1) {
        return 'today';
    }
    if (days === 1) {
        return 'yesterday';
    }
    return days < 7 ? `${days} days ago` : inToronto(date).format('MMM D');
};

/** "today, 1:12 PM", "yesterday, 4:18 PM" or "Jan 6" */
export const formatMoment = (date: string): string => {
    const isRecent = dayOf(date) >= addDays(today(), -1);
    return isRecent ? `${formatAgo(date)}, ${inToronto(date).format('h:mm A')}` : inToronto(date).format('MMM D');
};
