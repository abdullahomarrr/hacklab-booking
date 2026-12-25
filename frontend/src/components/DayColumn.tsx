import { Slot } from '../api/types';
import { CLOSE_HOUR, OPEN_HOUR } from '../lib/bookingRules';
import classNames from '../lib/classNames';
import { formatHour, formatHours, slotHours } from '../lib/time';
import styles from './DayColumn.module.css';

const LENGTH = CLOSE_HOUR - OPEN_HOUR;
const toPercent = (hours: number) => (hours / LENGTH) * 100;

interface DayColumnProps {
    booked: Slot[];
    request: Slot;
    requestLabel: string;
    hourStep?: number;
    className?: string;
}

/** One day from opening to closing, top to bottom, with the request in between what is already booked. */
const DayColumn = ({ booked, request, requestLabel, hourStep = 2, className }: DayColumnProps) => {
    const hours = Array.from({ length: Math.ceil(LENGTH / hourStep) }, (_, index) => OPEN_HOUR + index * hourStep);
    const blocks = [
        ...booked.map((slot) => ({ slot, label: 'Booked', isRequest: false })),
        { slot: request, label: requestLabel, isRequest: true },
    ];
    const summary = blocks.map(({ slot, label }) => `${label} ${formatHours(...slotHours(slot))}`).join('. ');

    return (
        <div role="img" aria-label={summary} className={classNames(styles.column, className)}>
            {hours.map((hour) => (
                <span key={hour} className={styles.hour} style={{ top: `${toPercent(hour - OPEN_HOUR)}%` }}>
                    {formatHour(hour)}
                </span>
            ))}
            {blocks.map(({ slot, label, isRequest }) => {
                const [from, to] = slotHours(slot);
                return (
                    <span
                        key={`${label} ${slot.startDate}`}
                        className={classNames(styles.block, isRequest && styles.highlighted)}
                        style={{
                            top: `calc(${toPercent(from - OPEN_HOUR)}% + 2px)`,
                            height: `calc(${toPercent(to - from)}% - 3px)`,
                        }}
                    >
                        {label}
                    </span>
                );
            })}
        </div>
    );
};

export default DayColumn;
