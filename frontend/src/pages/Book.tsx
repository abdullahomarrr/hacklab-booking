import { CSSProperties, ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useBookings, useRooms, useSchedule } from '../api/queries';
import { Booking, Profile, Room, ScheduleItem } from '../api/types';
import fieldStyles from '../components/Field.module.css';
import { ArrowRightIcon, CheckIcon, ClockIcon, GlobeIcon, PeopleIcon, PinIcon, ShieldIcon } from '../components/icons';
import { useMe } from '../components/Layout';
import MonthPicker from '../components/MonthPicker';
import Notice, { Loading } from '../components/Notice';
import Page from '../components/Page';
import Segmented from '../components/Segmented';
import Stepper from '../components/Stepper';
import useNow from '../hooks/useNow';
import { BookingChoice, bookPath, detailsPath, readChoice } from '../lib/bookingFlow';
import { DEFAULT_HOURS, MAX_HOURS, OPEN_HOURS } from '../lib/bookingRules';
import classNames from '../lib/classNames';
import { canBook, getHourStates, getStartTimes, HourState, StartTime } from '../lib/schedule';
import { canChange, isApproved } from '../lib/status';
import {
    atHour,
    Day,
    dayOf,
    formatClock,
    formatDay,
    formatHour,
    formatHours,
    inToronto,
    isDay,
    nextOpenDay,
    slotHours,
    today,
} from '../lib/time';
import styles from './Book.module.css';

const LENGTHS = Array.from({ length: MAX_HOURS }, (_, index) => ({ value: index + 1, label: `${index + 1}h` }));
const STATE_NAMES: Record<HourState, string> = { free: 'free', booked: 'booked', waiting: 'request waiting' };

const Fact = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
    <li>
        {icon}
        <span>{children}</span>
    </li>
);

interface RoomInfoProps {
    room: Room;
    rooms: Room[];
    me: Profile;
    onChange: (roomName: string) => void;
}

const RoomInfo = ({ room, rooms, me, onChange }: RoomInfoProps) => {
    const rules = room.roomRules?.split('\n').filter((rule) => rule.trim()) ?? [];
    const hasAccess = me.roomAccess.includes(room.roomName);
    return (
        <section aria-labelledby="room-name" className={styles.room}>
            <div className={styles.roomPick}>
                <label htmlFor="room">Room</label>
                <select
                    id="room"
                    className={fieldStyles.input}
                    value={room.roomName}
                    onChange={(event) => onChange(event.target.value)}
                >
                    {rooms.map(({ roomName, friendlyName }) => (
                        <option key={roomName} value={roomName}>
                            {roomName} · {friendlyName}
                        </option>
                    ))}
                </select>
            </div>
            <div className={styles.about}>
                <h1 id="room-name">{room.friendlyName}</h1>
                {room.description && <p>{room.description}</p>}
            </div>
            <ul className={styles.facts}>
                <Fact icon={<ClockIcon />}>1 to {MAX_HOURS} hours</Fact>
                <Fact icon={<PinIcon />}>{[room.roomName, room.building].filter(Boolean).join(', ')}</Fact>
                {room.capacity && <Fact icon={<PeopleIcon />}>Up to {room.capacity} people</Fact>}
                <Fact icon={<ShieldIcon />}>A faculty approver reviews it</Fact>
                {room.needTCardAccess && (
                    <Fact icon={<CheckIcon className={classNames(hasAccess && styles.active)} />}>
                        TCard access: {hasAccess ? <strong>active</strong> : 'added once you are approved'}
                    </Fact>
                )}
            </ul>
            {rules.length > 0 && (
                <div className={styles.rules}>
                    <h2>Room rules</h2>
                    <ol>
                        {rules.map((rule) => (
                            <li key={rule}>{rule}</li>
                        ))}
                    </ol>
                </div>
            )}
        </section>
    );
};

const DayBar = ({ room, day, items }: { room: Room; day: Day; items: ScheduleItem[] | undefined }) => {
    const states = getHourStates(items ?? [], day);
    const freeHours = states.filter(
        (state, index) => state === 'free' && atHour(day, OPEN_HOURS[index]) > new Date(),
    ).length;
    const freeText = day === today() ? `${freeHours} hours still free` : `${freeHours} of ${states.length} hours free`;
    return (
        <div className={styles.dayBar}>
            <div className={styles.dayBarHead}>
                <h3>
                    {formatDay(day, 'dddd')} in the {room.friendlyName}
                </h3>
                {items && <span>{freeText}</span>}
            </div>
            <div className={styles.hours}>
                {states.map((state, index) => {
                    const tip = `${formatHour(OPEN_HOURS[index])}, ${items ? STATE_NAMES[state] : 'not known yet'}`;
                    return (
                        <div
                            key={tip}
                            role="img"
                            aria-label={tip}
                            title={tip}
                            className={classNames(styles.hour, styles[state])}
                        />
                    );
                })}
            </div>
            <div className={styles.hourLabels} aria-hidden="true">
                {OPEN_HOURS.filter((_, index) => index % 2 === 0).map((hour) => (
                    <span key={hour}>{formatHour(hour)}</span>
                ))}
            </div>
            <div className={styles.legend} aria-hidden="true">
                <span>
                    <i className={styles.booked} />
                    Booked
                </span>
                <span>
                    <i className={styles.waiting} />
                    Request waiting
                </span>
                <span>
                    <i className={styles.free} />
                    Free
                </span>
            </div>
        </div>
    );
};

const SlotLink = ({ start: { hour, isWaiting }, hours, to }: { start: StartTime; hours: number; to: string }) => (
    <div className={styles.choice}>
        <Link
            to={to}
            className={classNames(styles.slot, isWaiting && styles.slotWaiting)}
            aria-label={`${formatClock(hour, hour + hours)}${isWaiting ? ', another request is waiting for review' : ''}`}
        >
            <span className={styles.atRest}>
                {isWaiting && <i className={styles.dot} />}
                {formatHour(hour).replace(' ', ':00 ')}
            </span>
            <span className={styles.onHover}>
                {isWaiting ? 'Request' : 'Book'} {formatHours(hour, hour + hours)}
                <ArrowRightIcon size={16} />
            </span>
        </Link>
        {isWaiting && (
            <div className={styles.why} role="note">
                <p>Another request for this time is waiting for review. You can still ask for it.</p>
            </div>
        )}
    </div>
);

interface TimesProps {
    room: Room;
    day: Day;
    hours: number;
    items: ScheduleItem[] | undefined;
    error: ApiError | undefined;
    change: Booking | undefined;
    toDetails: (hour: number) => string;
    onLength: (hours: number) => void;
}

const Times = ({ room, day, hours, items, error, change, toDetails, onLength }: TimesProps) => {
    useNow(); // keeps times that have passed from lingering
    const starts = getStartTimes(items ?? [], day, hours);

    const renderSlots = () => {
        if (room.approvers.length === 0) {
            return (
                <p className={styles.none}>Nobody can approve bookings for this room yet, so it cannot be booked.</p>
            );
        }
        if (!items) {
            return <p className={styles.none}>{error?.message ?? 'Looking up free times…'}</p>;
        }
        if (starts.length === 0) {
            return <p className={styles.none}>No free times of this length. Try a shorter one or another day.</p>;
        }
        return starts.map((start) => (
            <SlotLink key={start.hour} start={start} hours={hours} to={toDetails(start.hour)} />
        ));
    };

    return (
        <section aria-labelledby="times" className={styles.times}>
            <h2 id="times">{formatDay(day, 'dddd, MMMM D')}</h2>
            {change && (
                <p className={styles.moving}>
                    Moving “{change.title}” from {formatDay(dayOf(change.startDate), 'ddd, MMM D')},{' '}
                    {formatHours(...slotHours(change))}.{isApproved(change.status) && ' It needs to be approved again.'}
                </p>
            )}
            <div className={styles.length}>
                How long?
                <Segmented label="How long" tone="navy" options={LENGTHS} value={hours} onChange={onLength} />
            </div>
            <div className={styles.slots} style={{ '--count': Math.max(1, starts.length) } as CSSProperties}>
                {renderSlots()}
            </div>
            <p className={styles.hint}>
                <i className={styles.dot} />
                Yellow times have a request waiting. Booked times are hidden.
            </p>
        </section>
    );
};

/** What to start from: the address first, then the booking being changed, then the first room and open day. */
const getStartingPoint = (choice: BookingChoice, rooms: Room[], change: Booking | undefined) => {
    const wanted = choice.room ?? change?.room.roomName;
    const room =
        rooms.find(({ roomName }) => roomName === wanted) ?? rooms.find((r) => r.approvers.length > 0) ?? rooms[0];
    const day = choice.day ?? (change && dayOf(change.startDate)) ?? null;
    return { room, day: isDay(day) && canBook(day) ? day : nextOpenDay() };
};

/** Step 1: pick a room, day, length and start time. Every choice lives in the address. */
const Book = () => {
    const me = useMe();
    const [params, setParams] = useSearchParams();
    const { data: rooms, error: roomsError } = useRooms();
    const { data: bookings, error: bookingsError } = useBookings();

    const choice = readChoice(params);
    const change = bookings?.find((booking) => booking.id === choice.change && canChange(booking));
    const { room, day } = getStartingPoint(choice, rooms ?? [], change);
    const [changeFrom, changeTo] = change ? slotHours(change) : [0, DEFAULT_HOURS];
    const hours = params.has('hours') ? (choice.hours ?? DEFAULT_HOURS) : changeTo - changeFrom;

    const month = inToronto(atHour(day, 12)).startOf('month');
    const schedule = useSchedule(room?.roomName, month.toDate(), month.add(1, 'month').toDate());
    // The booking being changed gives up its own time, so that time counts as free.
    const items = schedule.data?.filter((item) => item.id !== change?.id);

    if (!rooms || !bookings) {
        return (
            <Page title="Book a room">
                <Loading error={roomsError ?? bookingsError} />
            </Page>
        );
    }
    if (!room) {
        return (
            <Page title="Book a room">
                <Notice title="There are no rooms yet" text="An admin needs to add one first." />
            </Page>
        );
    }

    const current: BookingChoice = { room: room.roomName, day, hours, group: choice.group, change: change?.id };
    const update = (changes: BookingChoice) =>
        setParams(bookPath({ ...current, ...changes }).split('?')[1], { replace: true });

    return (
        <Page title={change ? 'Change time' : 'Book a room'} isFit className={styles.page}>
            <Stepper current={0} />
            <div className={styles.panel}>
                <RoomInfo room={room} rooms={rooms} me={me} onChange={(roomName) => update({ room: roomName })} />
                <section aria-label="Day" className={styles.calendar}>
                    <MonthPicker value={day} onChange={(picked) => update({ day: picked })} />
                    <p className={styles.zone}>
                        <GlobeIcon size={16} />
                        Times are in Toronto time. Weekends are closed.
                    </p>
                    <DayBar room={room} day={day} items={items} />
                </section>
                <Times
                    room={room}
                    day={day}
                    hours={hours}
                    items={items}
                    error={schedule.error}
                    change={change}
                    toDetails={(hour) =>
                        detailsPath({ ...current, day: undefined, start: atHour(day, hour).toISOString() })
                    }
                    onLength={(length) => update({ hours: length })}
                />
            </div>
        </Page>
    );
};

export default Book;
