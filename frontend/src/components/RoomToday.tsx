import { useSchedule } from '../api/queries';
import { Profile, Room, ScheduleItem } from '../api/types';
import useNow from '../hooks/useNow';
import { detailsPath } from '../lib/bookingFlow';
import { CLOSE_HOUR, OPEN_HOUR } from '../lib/bookingRules';
import classNames from '../lib/classNames';
import { getHourStates, getStartTimes, onDay } from '../lib/schedule';
import { atHour, Day, formatDay, formatHour, formatHours, inToronto, nextOpenDay, slotHours, today } from '../lib/time';
import { ButtonLink } from './Button';
import styles from './RoomToday.module.css';

const toPercent = (hour: number) => ((hour - OPEN_HOUR) / (CLOSE_HOUR - OPEN_HOUR)) * 100;

/** "Hacklab is free until 2 PM" */
const describeNow = (room: Room, items: ScheduleItem[], day: Day, now: Date): string => {
    const hour = inToronto(now).hour();
    if (day !== today()) {
        return `${room.friendlyName} opens ${formatDay(day, 'dddd')} at ${formatHour(OPEN_HOUR)}`;
    }
    if (hour < OPEN_HOUR) {
        return `${room.friendlyName} opens at ${formatHour(OPEN_HOUR)}`;
    }
    const isBooked = getHourStates(items, day).map((state) => state === 'booked');
    const isBookedNow = isBooked[hour - OPEN_HOUR];
    const change = isBooked.findIndex((booked, index) => index > hour - OPEN_HOUR && booked !== isBookedNow);
    if (change === -1) {
        return `${room.friendlyName} is ${isBookedNow ? 'booked' : 'free'} for the rest of the day`;
    }
    return `${room.friendlyName} is ${isBookedNow ? 'booked' : 'free'} until ${formatHour(OPEN_HOUR + change)}`;
};

const describeRoom = (room: Room, me: Profile): string =>
    [
        room.roomName,
        room.building,
        room.capacity && `${room.capacity} seats`,
        room.needTCardAccess &&
            (me.roomAccess.includes(room.roomName) ? 'Your TCard opens this room' : 'Needs TCard access'),
    ]
        .filter(Boolean)
        .join(' · ');

/** The nearest free time that day: two hours if there are any, otherwise one. */
const QuickBook = ({ room, items, day }: { room: Room; items: ScheduleItem[]; day: Day }) => {
    const hours = [2, 1].find((length) => getStartTimes(items, day, length).length > 0);
    if (!hours || room.approvers.length === 0) {
        return (
            <ButtonLink to="/book" variant="primary" size="large">
                See other days
            </ButtonLink>
        );
    }
    const starts = getStartTimes(items, day, hours);
    const { hour } = starts.find((start) => !start.isWaiting) ?? starts[0];
    return (
        <ButtonLink
            to={detailsPath({ room: room.roomName, start: atHour(day, hour).toISOString(), hours })}
            variant="primary"
            size="large"
        >
            Book {formatHours(hour, hour + hours)}
        </ButtonLink>
    );
};

/** How one room looks today, or on the next open day once today is over. */
const RoomToday = ({ room, me }: { room: Room; me: Profile }) => {
    const now = useNow();
    const day = nextOpenDay();
    const { data, error } = useSchedule(room.roomName, atHour(day, 0), atHour(day, 23));
    const events = onDay(data ?? [], day);
    // Requests for the same start share one label.
    const labelled = events.filter(({ startDate }, index) => events[index - 1]?.startDate !== startDate);
    const nothing = `Nothing booked yet ${day === today() ? 'today' : `on ${formatDay(day, 'dddd')}`}.`;
    const clock = inToronto(now);
    const nowHour = clock.hour() + clock.minute() / 60;
    const isNowShown = day === today() && nowHour >= OPEN_HOUR;

    return (
        <section aria-labelledby="room-today" className={styles.card}>
            <div className={styles.head}>
                <div>
                    <h2 id="room-today">{data ? describeNow(room, data, day, now) : room.friendlyName}</h2>
                    <p>{describeRoom(room, me)}</p>
                </div>
                {data && <QuickBook room={room} items={data} day={day} />}
            </div>

            <div className={styles.scroll}>
                <div className={styles.day} role="group" aria-label={`${formatDay(day, 'dddd')}, 8 AM to 10 PM`}>
                    <span className={styles.hour} style={{ left: 0 }}>
                        {formatHour(OPEN_HOUR)}
                    </span>
                    <span className={styles.hour} style={{ right: 0 }}>
                        {formatHour(CLOSE_HOUR)}
                    </span>
                    {isNowShown && (
                        <span
                            className={classNames(styles.hour, styles.nowLabel)}
                            style={{ left: `clamp(20px, ${toPercent(nowHour)}%, calc(100% - 20px))` }}
                        >
                            Now
                        </span>
                    )}
                    <div className={styles.rail} aria-hidden="true">
                        {events.map((event) => {
                            const [from, to] = slotHours(event);
                            return (
                                <i
                                    key={event.id}
                                    className={classNames(!event.isApproved && styles.waiting)}
                                    style={{
                                        left: `${toPercent(from)}%`,
                                        width: `${toPercent(to) - toPercent(from)}%`,
                                    }}
                                />
                            );
                        })}
                    </div>
                    {isNowShown && (
                        <span className={styles.now} aria-hidden="true" style={{ left: `${toPercent(nowHour)}%` }} />
                    )}
                    {events.length === 0 && (
                        <p className={styles.event}>{data ? nothing : (error?.message ?? 'Looking up bookings…')}</p>
                    )}
                    {labelled.map((event, index) => {
                        const [from, to] = slotHours(event);
                        const following = labelled[index + 1];
                        const space = toPercent(following ? slotHours(following)[0] : CLOSE_HOUR) - toPercent(from);
                        return (
                            <div
                                key={event.id}
                                className={classNames(styles.event, isNowShown && to <= nowHour && styles.past)}
                                style={{ left: `${toPercent(from)}%`, maxWidth: `calc(${space}% - 10px)` }}
                                title={event.title ?? undefined}
                            >
                                <strong>{event.title ?? 'Waiting for approval'}</strong>
                                <span>{formatHours(from, to)}</span>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
};

export default RoomToday;
