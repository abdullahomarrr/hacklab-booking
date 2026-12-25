import { CSSProperties } from 'react';
import { Review, Slot } from '../api/types';
import { OPEN_HOUR, OPEN_HOURS } from '../lib/bookingRules';
import classNames from '../lib/classNames';
import { plural } from '../lib/people';
import { getOverlap } from '../lib/review';
import { getLanes } from '../lib/schedule';
import { dayOf, formatDay, formatHour, slotHours } from '../lib/time';
import styles from './ReviewTimeline.module.css';

const toColumns = ([from, to]: [number, number]) => `${from - OPEN_HOUR + 1} / ${to - OPEN_HOUR + 1}`;
const lengthOf = (slot: Slot) => slotHours(slot)[1] - slotHours(slot)[0];
const shortHour = (hour: number) => formatHour(hour).replace(' ', '').toLowerCase().slice(0, -1);

const summarize = (review: Review): string => {
    const free = [review, ...review.booked].reduce((hours, slot) => hours - lengthOf(slot), OPEN_HOURS.length);
    const clashing = review.clashes.length > 0 && ` · overlaps ${plural(review.clashes.length, 'other request')}`;
    return `${review.booked.length} booked · ${free} h still free${clashing || ''}`;
};

/** The day of a request, left to right: what is booked, this request, and below it whoever wants the same time. */
const ReviewTimeline = ({ review }: { review: Review }) => {
    const lanes = getLanes(review.clashes);
    const rows = 1 + Math.max(1, ...lanes.map(({ lanes: count }) => count));
    return (
        <div className={styles.timeline}>
            <div className={styles.head}>
                <strong>
                    {formatDay(dayOf(review.startDate), 'dddd, MMMM D')} in {review.room.roomName}
                </strong>
                <span>{summarize(review)}</span>
            </div>
            <div className={styles.scroll}>
                <div className={styles.hours} aria-hidden="true">
                    {OPEN_HOURS.map((hour) => (
                        <span key={hour}>{shortHour(hour)}</span>
                    ))}
                </div>
                <div className={styles.rows} style={{ '--rows': rows } as CSSProperties}>
                    {review.booked.map((block) => (
                        <div
                            key={block.id}
                            title={`${block.title}, ${block.author}`}
                            className={classNames(styles.block, styles.booked)}
                            style={{ gridColumn: toColumns(slotHours(block)), gridRow: 1 }}
                        >
                            {block.title}
                        </div>
                    ))}
                    <div
                        className={classNames(styles.block, styles.request)}
                        style={{ gridColumn: toColumns(slotHours(review)), gridRow: 1 }}
                    >
                        This request
                    </div>
                    {review.clashes.map((clash, index) => (
                        <div
                            key={clash.id}
                            title={`${clash.title}, ${clash.author}`}
                            className={classNames(styles.block, styles.clash)}
                            style={{ gridColumn: toColumns(slotHours(clash)), gridRow: lanes[index].lane + 2 }}
                        >
                            {clash.title}
                        </div>
                    ))}
                    {review.clashes.map((clash, index) => (
                        <div
                            key={clash.id}
                            aria-hidden="true"
                            className={styles.overlap}
                            style={{
                                gridColumn: toColumns(getOverlap(review, clash)),
                                gridRow: `1 / ${lanes[index].lane + 3}`,
                            }}
                        />
                    ))}
                </div>
            </div>
            <div className={styles.legend} aria-hidden="true">
                <span>
                    <i className={styles.request} />
                    This request
                </span>
                <span>
                    <i className={styles.booked} />
                    Booked
                </span>
                <span>
                    <i className={styles.clash} />
                    Another request waiting
                </span>
            </div>
        </div>
    );
};

export default ReviewTimeline;
