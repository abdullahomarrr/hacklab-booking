import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useBookings, useRooms } from '../api/queries';
import { Booking } from '../api/types';
import Mascot from '../components/Mascot';
import { Loading } from '../components/Notice';
import Page from '../components/Page';
import { listNames } from '../lib/people';
import { describeStatus, isApproved } from '../lib/status';
import { dayOf, formatClock, formatDay, slotHours } from '../lib/time';
import styles from './RequestSent.module.css';

const describe = ({ status }: Booking): [title: string, text: string] => {
    if (isApproved(status)) {
        return ['You have the room', 'It is on the calendar already.'];
    }
    if (status === 'denied') {
        return ['Request declined', 'My bookings shows why, and another time you can take.'];
    }
    if (status === 'cancelled') {
        return ['Booking cancelled', 'The time is open to others again.'];
    }
    return ['Request sent', 'We will let you know when it is decided, usually within a day.'];
};

/** Step 3: a receipt for the request that was just sent. */
const RequestSent = () => {
    const { id } = useParams();
    const { data: bookings, error } = useBookings();
    const { data: rooms, error: roomsError } = useRooms();
    const [replays, setReplays] = useState(0);

    if (!bookings || !rooms) {
        return (
            <Page title="Request sent">
                <Loading error={error ?? roomsError} />
            </Page>
        );
    }
    const booking = bookings.find((item) => item.id === id);
    if (!booking) {
        return <Navigate to="/bookings" replace />;
    }
    const approvers = rooms.find((room) => room.roomName === booking.room.roomName)?.approvers ?? [];
    const [title, text] = describe(booking);

    return (
        <Page title="Request sent" className={styles.page}>
            <div key={replays} className={styles.receipt}>
                <div className={styles.pop}>
                    <div className={styles.head}>
                        <h1>{title}</h1>
                        <p>{text}</p>
                        <button
                            type="button"
                            className={styles.mascot}
                            aria-label="Replay the animation"
                            onClick={() => setReplays(replays + 1)}
                        >
                            <Mascot width={104} />
                        </button>
                    </div>
                </div>
                <div className={styles.lift}>
                    <div className={styles.slot}>
                        <div className={styles.paper}>
                            <h2>{booking.title}</h2>
                            <dl>
                                <div>
                                    <dt>Room</dt>
                                    <dd>
                                        {booking.room.friendlyName}, {booking.room.roomName}
                                    </dd>
                                </div>
                                <div>
                                    <dt>Date</dt>
                                    <dd>{formatDay(dayOf(booking.startDate), 'ddd, MMM D')}</dd>
                                </div>
                                <div>
                                    <dt>Time</dt>
                                    <dd>{formatClock(...slotHours(booking))}</dd>
                                </div>
                                <div>
                                    <dt>People</dt>
                                    <dd>{booking.people}</dd>
                                </div>
                            </dl>
                            <dl>
                                {booking.status === 'pending' && (
                                    <div>
                                        <dt>Sent to</dt>
                                        <dd>{approvers.length > 0 ? listNames(approvers) : 'An admin'}</dd>
                                    </div>
                                )}
                                <div>
                                    <dt>Status</dt>
                                    <dd>{booking.status === 'pending' ? 'In review' : describeStatus(booking)[0]}</dd>
                                </div>
                            </dl>
                            <div className={styles.actions}>
                                <Link to="/bookings">View my bookings</Link>
                                <Link to="/book">Book another time</Link>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </Page>
    );
};

export default RequestSent;
