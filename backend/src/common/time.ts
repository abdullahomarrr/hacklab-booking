import dayjs, { Dayjs } from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { TIME_ZONE } from '../config/bookingRules';

dayjs.extend(utc);
dayjs.extend(timezone);

/** The given moment on a Toronto clock, whatever time zone the server runs in. */
export const inToronto = (date: Date | string = new Date()): Dayjs => dayjs(date).tz(TIME_ZONE);

/** The moment a Toronto clock shows `hour` on the same day as `day`. */
export const atHour = (day: Dayjs, hour: number): Date =>
  dayjs.tz(`${day.format('YYYY-MM-DD')}T${String(hour).padStart(2, '0')}:00:00`, TIME_ZONE).toDate();

export const isWeekend = (day: Dayjs): boolean => day.day() === 0 || day.day() === 6;

/** eg. "Mon, Jan 11 · 4:00 – 6:00 PM" */
export const formatRange = (start: Date, end: Date): string => {
  const [from, to] = [inToronto(start), inToronto(end)];
  const sameHalf = from.format('A') === to.format('A');
  return `${from.format('ddd, MMM D')} · ${from.format(sameHalf ? 'h:mm' : 'h:mm A')} – ${to.format('h:mm A')}`;
};

/** The first day of the current school term, which start in January, May and September. */
export const termStart = (): Date => {
  const now = inToronto();
  const month = Math.floor(now.month() / 4) * 4;
  return atHour(now.month(month).date(1), 0);
};
