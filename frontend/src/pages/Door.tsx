import { useParams } from 'react-router-dom';
import useSWR from 'swr';
import { api, ApiError } from '../api/client';
import Mascot from '../components/Mascot';
import { Loading } from '../components/Notice';
import useNow from '../hooks/useNow';
import { CLOSE_HOUR, OPEN_HOUR, OPEN_HOURS } from '../lib/bookingRules';
import { dayOf, endHourOf, formatHour, formatHours, hourOf, inToronto, slotHours, today } from '../lib/time';
import styles from './Door.module.css';

interface DoorBooking {
    id: string;
    title: string;
    bookedBy: string;
    start: string;
    end: string;
}

interface DoorSchedule {
    roomName: string;
    friendlyName: string;
    bookings: DoorBooking[];
}

const toPercent = (hour: number) => `${((hour - OPEN_HOUR) / (CLOSE_HOUR - OPEN_HOUR)) * 100}%`;

/** The screen next to a room's door. It needs no sign-in, and tapping it fills the screen. */
const Door = () => {
    const { roomName = '' } = useParams();
    const now = useNow();
    const { data: room, error } = useSWR<DoorSchedule, ApiError>(
        `/joan6/${encodeURIComponent(roomName)}`,
        (path: string) => api.get<DoorSchedule>(path),
        { refreshInterval: 60_000 },
    );
    if (!room) {
        return <Loading error={error} />;
    }

    const bookings = room.bookings
        .map(({ start, end, ...rest }) => ({ ...rest, startDate: start, endDate: end }))
        .filter((booking) => dayOf(booking.startDate) === today());
    const clock = inToronto(now);
    const hour = clock.hour() + clock.minute() / 60;
    const current = bookings.find((booking) => hourOf(booking.startDate) <= hour && endHourOf(booking) > hour);
    const next = bookings.find((booking) => hourOf(booking.startDate) > hour);
    // Bookings can follow each other without a break, so the room is only free after the last of them.
    const freeAt = bookings.reduce(
        (until, booking) => (hourOf(booking.startDate) === until ? endHourOf(booking) : until),
        current ? endHourOf(current) : 0,
    );

    return (
        <main className={styles.door} onClick={() => void document.documentElement.requestFullscreen?.()}>
            <section className={styles.status}>
                <div className={styles.top}>
                    <span>
                        {room.friendlyName} · {room.roomName}
                    </span>
                    <time>{clock.format('ddd, MMMM D, h:mm A')}</time>
                </div>
                {current ? (
                    <div>
                        <p>Booked by {current.bookedBy}</p>
                        <h2>{current.title}</h2>
                        <p>{formatHours(...slotHours(current))}</p>
                    </div>
                ) : (
                    <Mascot width={320} />
                )}
                <div>
                    <h1>{current ? 'Busy' : 'Free'}</h1>
                    {current && <p>Free again at {formatHour(freeAt)}</p>}
                    {!current && (
                        <p>{next ? `Until ${formatHour(hourOf(next.startDate))}` : 'For the rest of the day'}</p>
                    )}
                </div>
            </section>
            <section className={styles.day} aria-label="Bookings today">
                <div className={styles.rail}>
                    {OPEN_HOURS.map((open) => (
                        <div key={open} className={styles.hour} style={{ top: toPercent(open) }}>
                            <span>{formatHour(open)}</span>
                        </div>
                    ))}
                    {bookings.map((booking) => {
                        const [from, to] = slotHours(booking);
                        return (
                            <div
                                key={booking.id}
                                className={styles.booking}
                                style={{ top: toPercent(from), bottom: `calc(100% - ${toPercent(to)})` }}
                            >
                                <strong>{booking.title}</strong>
                                <span>
                                    {formatHours(from, to)} · {booking.bookedBy}
                                </span>
                            </div>
                        );
                    })}
                    {hour >= OPEN_HOUR && hour < CLOSE_HOUR && (
                        <div className={styles.now} style={{ top: toPercent(hour) }} />
                    )}
                </div>
            </section>
        </main>
    );
};

export default Door;
