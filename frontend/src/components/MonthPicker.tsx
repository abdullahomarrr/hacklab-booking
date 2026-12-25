import dayjs from 'dayjs';
import { CSSProperties, useState } from 'react';
import { MAX_DAYS_AHEAD } from '../lib/bookingRules';
import { canBook } from '../lib/schedule';
import { addDays, Day, formatDay, nextOpenDay, today } from '../lib/time';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import styles from './MonthPicker.module.css';

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const monthOf = (day: Day): Day => `${day.slice(0, 7)}-01`;
const shiftMonth = (month: Day, count: number): Day => dayjs(month).add(count, 'month').format('YYYY-MM-DD');

interface MonthPickerProps {
    value: Day;
    onChange: (day: Day) => void;
}

/** A month at a time, with only the weekdays that can still be booked enabled. */
const MonthPicker = ({ value, onChange }: MonthPickerProps) => {
    const [month, setMonth] = useState(() => monthOf(value));
    const firstDay = nextOpenDay();
    const lastDay = addDays(today(), MAX_DAYS_AHEAD);

    const offset = dayjs(month).day();
    const days = Array.from({ length: dayjs(month).daysInMonth() }, (_, index) => addDays(month, index));
    const valueCell = offset + days.indexOf(value);

    return (
        <div className={styles.picker}>
            <div className={styles.head}>
                <h2>Select a date</h2>
                <div className={styles.months}>
                    <button
                        type="button"
                        aria-label="Previous month"
                        disabled={month <= monthOf(firstDay)}
                        onClick={() => setMonth(shiftMonth(month, -1))}
                    >
                        <ChevronLeftIcon />
                    </button>
                    <strong aria-live="polite">{formatDay(month, 'MMMM YYYY')}</strong>
                    <button
                        type="button"
                        aria-label="Next month"
                        disabled={month >= monthOf(lastDay)}
                        onClick={() => setMonth(shiftMonth(month, 1))}
                    >
                        <ChevronRightIcon />
                    </button>
                </div>
            </div>
            <div className={styles.weekdays} aria-hidden="true">
                {WEEKDAYS.map((weekday) => (
                    <span key={weekday}>{weekday}</span>
                ))}
            </div>
            <div className={styles.days}>
                {days.includes(value) && (
                    <span
                        className={styles.marker}
                        aria-hidden="true"
                        style={{ '--col': valueCell % 7, '--row': Math.floor(valueCell / 7) } as CSSProperties}
                    />
                )}
                {days.map((day, index) => {
                    const isClosed = !canBook(day);
                    return (
                        <button
                            key={day}
                            type="button"
                            className={styles.day}
                            style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
                            aria-label={`${formatDay(day, 'dddd, MMMM D')}${isClosed ? ', unavailable' : ''}`}
                            aria-pressed={day === value}
                            disabled={isClosed}
                            onClick={() => onChange(day)}
                        >
                            {formatDay(day, 'D')}
                        </button>
                    );
                })}
            </div>
        </div>
    );
};

export default MonthPicker;
