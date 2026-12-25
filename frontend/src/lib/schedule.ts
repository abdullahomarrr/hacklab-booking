import { ScheduleItem, Slot } from '../api/types';
import { CLOSE_HOUR, MAX_DAYS_AHEAD, OPEN_HOURS } from './bookingRules';
import { addDays, atHour, Day, dayOf, isWeekend, nextOpenDay, slotHours, today } from './time';

/** Whether a day is open, and close enough to book. */
export const canBook = (day: Day): boolean =>
    !isWeekend(day) && day >= nextOpenDay() && day <= addDays(today(), MAX_DAYS_AHEAD);

export type HourState = 'free' | 'booked' | 'waiting';

export const onDay = <T extends Slot>(items: T[], day: Day): T[] =>
    items.filter((item) => dayOf(item.startDate) === day);

const covers = (item: Slot, hour: number) => {
    const [from, to] = slotHours(item);
    return hour >= from && hour < to;
};

/** What each open hour of a day looks like, from 8 AM on. */
export const getHourStates = (items: ScheduleItem[], day: Day): HourState[] => {
    const ofDay = onDay(items, day);
    return OPEN_HOURS.map((hour) => {
        const covering = ofDay.filter((item) => covers(item, hour));
        if (covering.some((item) => item.isApproved)) {
            return 'booked';
        }
        return covering.length > 0 ? 'waiting' : 'free';
    });
};

export interface StartTime {
    hour: number;
    isWaiting: boolean; // someone else has asked for part of this time
}

/** The hours a booking of this length can start at. Times you already asked for are left out, like booked ones. */
export const getStartTimes = (items: ScheduleItem[], day: Day, hours: number): StartTime[] => {
    const ofDay = onDay(items, day);
    return OPEN_HOURS.filter((hour) => hour + hours <= CLOSE_HOUR && atHour(day, hour) > new Date()).flatMap((hour) => {
        const inTheWay = ofDay.filter((item) => {
            const [from, to] = slotHours(item);
            return from < hour + hours && to > hour;
        });
        const isTaken = inTheWay.some((item) => item.isApproved || item.isMine);
        return isTaken ? [] : [{ hour, isWaiting: inTheWay.length > 0 }];
    });
};

interface Lane {
    lane: number;
    lanes: number; // how many the overlapping blocks around it need
}

/** Puts blocks that overlap next to each other. Expects them sorted by start. */
export const getLanes = (items: Slot[]): Lane[] => {
    const result: Lane[] = [];
    let cluster: Lane[] = [];
    let laneEnds: string[] = [];
    items.forEach(({ startDate, endDate }) => {
        if (laneEnds.every((end) => end <= startDate)) {
            cluster = [];
            laneEnds = [];
        }
        const open = laneEnds.findIndex((end) => end <= startDate);
        const lane = open === -1 ? laneEnds.length : open;
        laneEnds[lane] = endDate;
        cluster.push({ lane, lanes: 1 });
        cluster.forEach((block) => (block.lanes = laneEnds.length));
        result.push(cluster[cluster.length - 1]);
    });
    return result;
};
