import { Link } from 'react-router-dom';
import { useBookings, useGroups, useRooms } from '../api/queries';
import { Booking, Group, Profile, Room } from '../api/types';
import BigDate from '../components/BigDate';
import { Button, ButtonLink } from '../components/Button';
import GroupCard from '../components/GroupCard';
import { PlusIcon } from '../components/icons';
import Label from '../components/Label';
import { useMe } from '../components/Layout';
import { Loading } from '../components/Notice';
import Page from '../components/Page';
import RoomToday from '../components/RoomToday';
import { downloadCalendarFile } from '../lib/calendarFile';
import classNames from '../lib/classNames';
import { describeParty, listNames, shortName } from '../lib/people';
import { describeStatus, isApproved, isOpen } from '../lib/status';
import { dayOf, formatClock, formatDay, inToronto, isPast, slotHours, today } from '../lib/time';
import styles from './Home.module.css';

const SHOWN_BOOKINGS = 2;
const SHOWN_GROUPS = 3;

const greeting = (): string => {
    const hour = inToronto().hour();
    if (hour < 12) {
        return 'Good morning';
    }
    return hour < 18 ? 'Good afternoon' : 'Good evening';
};

/** Invites always make the cut, since they are waiting for an answer. */
const pickGroups = (groups: Group[]): Group[] => {
    const invites = groups.filter((group) => group.role === 'invited');
    const joined = groups.filter((group) => group.role !== 'invited');
    return [...joined.slice(0, Math.max(0, SHOWN_GROUPS - invites.length)), ...invites].slice(0, SHOWN_GROUPS);
};

const UpcomingBooking = ({ booking, rooms, me }: { booking: Booking; rooms: Room[]; me: Profile }) => {
    const [status, tone] = describeStatus(booking);
    const day = dayOf(booking.startDate);
    const approvers = rooms.find((room) => room.roomName === booking.room.roomName)?.approvers ?? [];
    return (
        <article className={styles.booking}>
            <BigDate day={day} />
            <div className={styles.bookingText}>
                <div className={styles.titleRow}>
                    <h3>{booking.title}</h3>
                    <Label tone={tone}>{status}</Label>
                </div>
                <p>
                    {formatDay(day, 'dddd')} · {formatClock(...slotHours(booking))} · {booking.room.friendlyName} ·{' '}
                    {describeParty(booking, me.utorid)}
                </p>
                {booking.status === 'pending' && approvers.length > 0 && (
                    <p>Sent to {listNames(approvers)} · usually answered within 1 business day</p>
                )}
            </div>
            <div className={styles.actions}>
                {isApproved(booking.status) && (
                    <Button onClick={() => downloadCalendarFile(booking)}>Add to calendar</Button>
                )}
                <ButtonLink to="/bookings" variant="ghost">
                    Manage
                </ButtonLink>
            </div>
        </article>
    );
};

const BeforeYouBook = ({ room, me }: { room: Room; me: Profile }) => (
    <aside aria-labelledby="tips" className={styles.tips}>
        <h2 id="tips">Before you book</h2>
        <ul>
            <li>Bookings are 1 to 4 hours, Monday to Friday, 8 AM – 10 PM.</li>
            <li>A faculty approver reviews each request. You hear back either way.</li>
            {room.needTCardAccess && (
                <li>
                    Your TCard needs access to {room.roomName}.{' '}
                    {me.roomAccess.includes(room.roomName)
                        ? 'Yours is already active.'
                        : 'We ask for it when your first booking is approved.'}
                </li>
            )}
        </ul>
        <Link to="/book">Read the room rules</Link>
    </aside>
);

const Home = () => {
    const me = useMe();
    const { data: rooms, error: roomsError } = useRooms();
    const { data: bookings, error: bookingsError } = useBookings();
    const { data: groups, error: groupsError } = useGroups();

    if (!rooms || !bookings || !groups) {
        return (
            <Page title="Home">
                <Loading error={roomsError ?? bookingsError ?? groupsError} />
            </Page>
        );
    }

    const mainRoom = rooms.find((room) => room.approvers.length > 0) ?? rooms.at(0);
    const upcoming = bookings.filter((booking) => isOpen(booking.status) && !isPast(booking.endDate));

    return (
        <Page title="Home" isFit className={styles.page}>
            <header className={styles.header}>
                <div>
                    <p>{formatDay(today(), 'dddd, MMMM D')}</p>
                    <h1>
                        {greeting()}, {shortName(me.name)}
                    </h1>
                </div>
                <ButtonLink to="/book" size="large">
                    <PlusIcon size={16} />
                    Book {mainRoom ? `the ${mainRoom.friendlyName}` : 'a room'}
                </ButtonLink>
            </header>

            {mainRoom && <RoomToday room={mainRoom} me={me} />}

            <div className={styles.columns}>
                <section aria-labelledby="upcoming" className={styles.upcoming}>
                    <div className={styles.sectionHead}>
                        <h2 id="upcoming">Your upcoming bookings</h2>
                        <Link to="/bookings">View all</Link>
                    </div>
                    {upcoming.slice(0, SHOWN_BOOKINGS).map((booking) => (
                        <UpcomingBooking key={booking.id} booking={booking} rooms={rooms} me={me} />
                    ))}
                    {upcoming.length === 0 && (
                        <p className={styles.empty}>
                            Nothing booked yet. <Link to="/book">Pick a time</Link>
                        </p>
                    )}
                </section>
                {mainRoom && <BeforeYouBook room={mainRoom} me={me} />}
            </div>

            <section aria-labelledby="groups" className={styles.groups}>
                <div className={styles.sectionHead}>
                    <h2 id="groups">Your groups</h2>
                    <Link to="/groups">{groups.length > 0 ? 'Manage groups' : 'Create a group'}</Link>
                </div>
                {groups.length > 0 ? (
                    <div className={styles.groupGrid}>
                        {pickGroups(groups).map((group) => (
                            <GroupCard
                                key={group.id}
                                group={group}
                                className={classNames(styles.group, group.role === 'invited' && styles.invited)}
                            />
                        ))}
                    </div>
                ) : (
                    <p className={styles.empty}>Use a group when teammates should see and manage the same bookings.</p>
                )}
            </section>
        </Page>
    );
};

export default Home;
