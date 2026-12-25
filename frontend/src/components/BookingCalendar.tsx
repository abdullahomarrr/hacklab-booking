import dayjs from 'dayjs';
import { CSSProperties, useState } from 'react';
import { Link } from 'react-router-dom';
import { Booking } from '../api/types';
import useNow from '../hooks/useNow';
import { bookPath } from '../lib/bookingFlow';
import { CLOSE_HOUR, MAX_DAYS_AHEAD, OPEN_HOUR } from '../lib/bookingRules';
import classNames from '../lib/classNames';
import { getLanes, onDay } from '../lib/schedule';
import { isApproved } from '../lib/status';
import {
    addDays,
    Day,
    dayOf,
    formatDay,
    formatHour,
    formatHours,
    inToronto,
    isPast,
    isWeekend,
    nextOpenDay,
    slotHours,
    today,
    toWeekday,
} from '../lib/time';
import styles from './BookingCalendar.module.css';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import Segmented from './Segmented';

type View = 'week' | 'month';

const VIEWS: { value: View; label: string }[] = [
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const HOUR_LABELS = [8, 12, 16, 20];
const MAX_CHIPS = 2;

const lookOf = ({ status, endDate }: Booking) => {
    if (status === 'denied') {
        return styles.denied;
    }
    if (isPast(endDate)) {
        return styles.over;
    }
    return isApproved(status) ? styles.approved : styles.pending;
};

/** The week view starts today instead of on Monday, so it always shows five days that matter. */
const firstDay = () => toWeekday(today());
const weekOf = (day: Day) => Math.floor(dayjs(day).diff(firstDay(), 'day') / 7);
const monthOf = (day: Day) => dayjs(`${day.slice(0, 7)}-01`).diff(`${today().slice(0, 7)}-01`, 'month');

const getWeek = (offset: number): Day[] => {
    const start = addDays(firstDay(), offset * 7);
    return Array.from({ length: 7 }, (_, index) => addDays(start, index)).filter((day) => !isWeekend(day));
};

/** Every weekday of the month, filled up to whole weeks. */
const getMonth = (month: Day): Day[] => {
    const firstWeekday = toWeekday(month);
    const monday = addDays(firstWeekday, 1 - dayjs(firstWeekday).day());
    const lastDay = dayjs(month).endOf('month');
    const weeks = Math.floor(lastDay.diff(monday, 'day') / 7) + 1;
    return Array.from({ length: weeks * 7 }, (_, index) => addDays(monday, index)).filter((day) => !isWeekend(day));
};

const getWeekTitle = (days: Day[]): string => {
    const [first, last] = [days[0], days[days.length - 1]];
    const isSameMonth = first.slice(0, 7) === last.slice(0, 7);
    return `${formatDay(first, 'MMMM D')} – ${formatDay(last, isSameMonth ? 'D' : 'MMMM D')}`;
};

interface BlockProps {
    booking: Booking;
    isMarked: boolean;
    isDetailed?: boolean;
    style?: CSSProperties;
    onHover: (id: string | null) => void;
    onPick: (booking: Booking) => void;
}

const Block = ({ booking, isMarked, isDetailed = false, style, onHover, onPick }: BlockProps) => {
    const [from, to] = slotHours(booking);
    const time = formatHours(from, to);
    return (
        <button
            type="button"
            className={classNames(styles.block, lookOf(booking), isMarked && styles.marked)}
            style={style}
            title={`${booking.title}, ${time}`}
            onClick={() => onPick(booking)}
            onMouseEnter={() => onHover(booking.id)}
            onMouseLeave={() => onHover(null)}
        >
            {isDetailed ? (
                <>
                    <span>{booking.title}</span>
                    {to - from > 1 && <span>{time}</span>}
                </>
            ) : (
                booking.title
            )}
        </button>
    );
};

const Now = ({ now }: { now: Date }) => {
    const clock = inToronto(now);
    const hours = clock.hour() + clock.minute() / 60 - OPEN_HOUR;
    return hours >= 0 && hours < CLOSE_HOUR - OPEN_HOUR ? (
        <div className={styles.now} style={{ top: `calc(${hours} * var(--hour) - 1px)` }}>
            <span>Now, {clock.format('h:mm A')}</span>
        </div>
    ) : null;
};

interface CalendarViewProps {
    days: Day[];
    bookings: Booking[];
    marked: string | null;
    onHover: (id: string | null) => void;
    onPick: (booking: Booking) => void;
}

const Week = ({ days, bookings, marked, onHover, onPick }: CalendarViewProps) => {
    const now = useNow();
    return (
        <div className={styles.week}>
            <span />
            {days.map((day) => (
                <span key={day} className={styles.weekday}>
                    {day === today() ? 'Today' : formatDay(day, 'ddd')} <strong>{formatDay(day, 'D')}</strong>
                </span>
            ))}
            <div className={styles.hours} aria-hidden="true">
                {HOUR_LABELS.map((hour) => (
                    <span key={hour} style={{ top: `calc(${hour - OPEN_HOUR} * var(--hour))` }}>
                        {formatHour(hour)}
                    </span>
                ))}
            </div>
            {days.map((day) => {
                const ofDay = onDay(bookings, day);
                const lanes = getLanes(ofDay);
                return (
                    <div key={day} className={styles.day}>
                        {day >= nextOpenDay() && day <= addDays(today(), MAX_DAYS_AHEAD) && (
                            <Link
                                to={bookPath({ day })}
                                className={styles.book}
                                aria-label={`Book on ${formatDay(day, 'dddd, MMMM D')}`}
                            >
                                Book
                            </Link>
                        )}
                        {day === today() && <Now now={now} />}
                        {ofDay.map((booking, index) => {
                            const [from, to] = slotHours(booking);
                            const { lane, lanes: count } = lanes[index];
                            const width = `(100% - 10px) / ${count}`;
                            return (
                                <Block
                                    key={booking.id}
                                    booking={booking}
                                    isDetailed
                                    isMarked={marked === booking.id}
                                    style={{
                                        top: `calc(${from - OPEN_HOUR} * var(--hour) + 1px)`,
                                        height: `calc(${to - from} * var(--hour) - 2px)`,
                                        left: `calc(5px + ${lane} * ${width})`,
                                        width: `calc(${width} - ${lane < count - 1 ? 2 : 0}px)`,
                                    }}
                                    onHover={onHover}
                                    onPick={onPick}
                                />
                            );
                        })}
                    </div>
                );
            })}
        </div>
    );
};

interface MonthProps extends CalendarViewProps {
    month: Day;
    onOpenDay: (day: Day) => void;
}

const Month = ({ month, days, bookings, marked, onHover, onPick, onOpenDay }: MonthProps) => (
    <div className={styles.month}>
        {WEEKDAYS.map((weekday) => (
            <span key={weekday} className={styles.weekday}>
                {weekday}
            </span>
        ))}
        <div className={styles.weeks}>
            {days.map((day) => {
                const ofDay = onDay(bookings, day);
                const shown = ofDay.length > MAX_CHIPS ? ofDay.slice(0, MAX_CHIPS - 1) : ofDay;
                const isOutside = day.slice(0, 7) !== month.slice(0, 7);
                return (
                    <div key={day} className={styles.cell}>
                        <span
                            className={classNames(
                                styles.date,
                                isOutside && styles.outside,
                                day === today() && styles.today,
                            )}
                        >
                            {formatDay(day, 'D')}
                        </span>
                        <div className={styles.chips}>
                            {shown.map((booking) => (
                                <Block
                                    key={booking.id}
                                    booking={booking}
                                    isMarked={marked === booking.id}
                                    onHover={onHover}
                                    onPick={onPick}
                                />
                            ))}
                            {ofDay.length > shown.length && (
                                <button type="button" className={styles.more} onClick={() => onOpenDay(day)}>
                                    +{ofDay.length - shown.length} more
                                </button>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    </div>
);

interface BookingCalendarProps {
    bookings: Booking[];
    marked: string | null;
    onHover: (id: string | null) => void;
    onPick: (booking: Booking) => void;
}

const BookingCalendar = ({ bookings, marked, onHover, onPick }: BookingCalendarProps) => {
    const [view, setView] = useState<View>('week');
    const [offset, setOffset] = useState(0);

    const shown = bookings.filter((booking) => booking.status !== 'cancelled');
    const month = dayjs(`${today().slice(0, 7)}-01`)
        .add(offset, 'month')
        .format('YYYY-MM-DD');
    const days = view === 'week' ? getWeek(offset) : getMonth(month);

    const pageOf = view === 'week' ? weekOf : monthOf;
    const firstPage = Math.min(0, ...shown.map((booking) => pageOf(dayOf(booking.startDate))));
    const lastPage = pageOf(addDays(today(), MAX_DAYS_AHEAD));

    const openDay = (day: Day) => {
        setView('week');
        setOffset(weekOf(day));
    };
    const pick = (booking: Booking) => {
        openDay(dayOf(booking.startDate));
        onPick(booking);
    };

    return (
        <section aria-labelledby="calendar-title" className={styles.card}>
            <div className={styles.head}>
                <h2 id="calendar-title" aria-live="polite">
                    {view === 'week' ? getWeekTitle(days) : formatDay(month, 'MMMM YYYY')}
                </h2>
                <div className={styles.controls}>
                    <Segmented
                        label="Calendar view"
                        options={VIEWS}
                        value={view}
                        onChange={(next) => {
                            setView(next);
                            setOffset(0);
                        }}
                        className={styles.views}
                    />
                    <button
                        type="button"
                        className={styles.arrow}
                        aria-label={`Previous ${view}`}
                        disabled={offset <= firstPage}
                        onClick={() => setOffset(offset - 1)}
                    >
                        <ChevronLeftIcon size={16} />
                    </button>
                    <button
                        type="button"
                        className={styles.arrow}
                        aria-label={`Next ${view}`}
                        disabled={offset >= lastPage}
                        onClick={() => setOffset(offset + 1)}
                    >
                        <ChevronRightIcon size={16} />
                    </button>
                </div>
            </div>
            <div className={styles.scroll}>
                {view === 'week' ? (
                    <Week days={days} bookings={shown} marked={marked} onHover={onHover} onPick={pick} />
                ) : (
                    <Month
                        month={month}
                        days={days}
                        bookings={shown}
                        marked={marked}
                        onHover={onHover}
                        onPick={pick}
                        onOpenDay={openDay}
                    />
                )}
            </div>
        </section>
    );
};

export default BookingCalendar;
