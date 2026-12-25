import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useBookings } from '../api/queries';
import { Booking } from '../api/types';
import BigDate from '../components/BigDate';
import BookingCalendar from '../components/BookingCalendar';
import { Button, ButtonLink } from '../components/Button';
import Dialog from '../components/Dialog';
import { PlusIcon } from '../components/icons';
import { useMe } from '../components/Layout';
import Mascot from '../components/Mascot';
import Notice, { Loading } from '../components/Notice';
import Page, { PageHeader } from '../components/Page';
import useAction from '../hooks/useAction';
import { bookPath, moveTo } from '../lib/bookingFlow';
import classNames from '../lib/classNames';
import { describeParty } from '../lib/people';
import { describeStatus, isOpen } from '../lib/status';
import { Day, dayOf, formatAgo, formatClock, formatDay, formatHours, isPast, slotHours } from '../lib/time';
import styles from './MyBookings.module.css';

type Tab = 'upcoming' | 'action' | 'past' | 'cancelled';

const TABS: { id: Tab; label: string; empty: string }[] = [
    { id: 'upcoming', label: 'Upcoming', empty: 'Your next bookings show up here.' },
    { id: 'action', label: 'Needs action', empty: 'Requests that were declined show up here.' },
    { id: 'past', label: 'Past', empty: 'Bookings show up here once they are over.' },
    { id: 'cancelled', label: 'Cancelled', empty: 'Bookings you cancel show up here.' },
];

const tabOf = ({ status, startDate, endDate }: Booking): Tab => {
    if (status === 'cancelled') {
        return 'cancelled';
    }
    if (status === 'denied') {
        return isPast(startDate) ? 'past' : 'action';
    }
    return isPast(endDate) ? 'past' : 'upcoming';
};

const groupByDay = (bookings: Booking[]): [Day, Booking[]][] => {
    const days = new Map<Day, Booking[]>();
    bookings.forEach((booking) => {
        const day = dayOf(booking.startDate);
        days.set(day, [...(days.get(day) ?? []), booking]);
    });
    return [...days];
};

const WhyDeclined = ({ booking }: { booking: Booking }) => {
    const { suggestion } = booking;
    return (
        <div className={styles.why}>
            <Mascot mood="sad" width={56} />
            <div>
                <strong>Why {booking.decidedBy ?? 'an approver'} declined</strong>
                <p>{booking.reason ?? 'No reason was given.'}</p>
            </div>
            {booking.canManage && (
                <ButtonLink
                    variant="primary"
                    to={suggestion ? moveTo(booking, suggestion) : bookPath({ change: booking.id })}
                >
                    {suggestion
                        ? `Book ${formatDay(dayOf(suggestion.startDate), 'ddd')} ${formatClock(...slotHours(suggestion))} instead`
                        : 'Pick another time'}
                </ButtonLink>
            )}
        </div>
    );
};

interface BookingRowProps {
    booking: Booking;
    isMarked: boolean;
    onHover: (id: string | null) => void;
    onCancel: () => void;
}

const BookingRow = ({ booking, isMarked, onHover, onCancel }: BookingRowProps) => {
    const me = useMe();
    const tab = tabOf(booking);
    const [status, tone] = describeStatus(booking);
    return (
        <article
            className={classNames(styles.booking, isMarked && styles.marked)}
            onMouseEnter={() => onHover(booking.id)}
            onMouseLeave={() => onHover(null)}
        >
            <div className={styles.main}>
                <div className={styles.text}>
                    <h3>{booking.title}</h3>
                    <p>
                        {formatHours(...slotHours(booking))} · {booking.room.friendlyName} ·{' '}
                        {describeParty(booking, me.utorid)}
                        {booking.status === 'needTCard' && ' · The TCard office is adding your access'}
                    </p>
                </div>
                <span className={classNames(styles.status, styles[tone])}>
                    {tone === 'amber' ? `Waiting since ${formatAgo(booking.createdAt)}` : status}
                </span>
                {tab === 'upcoming' && booking.canManage && (
                    <div className={styles.actions}>
                        {!isPast(booking.startDate) && (
                            <ButtonLink variant="ghost" to={bookPath({ change: booking.id })}>
                                Change time
                            </ButtonLink>
                        )}
                        <Button variant="quiet" className={styles.cancel} onClick={onCancel}>
                            Cancel
                        </Button>
                    </div>
                )}
            </div>
            {tab === 'action' && <WhyDeclined booking={booking} />}
        </article>
    );
};

const CancelDialog = ({ booking, onClose }: { booking: Booking; onClose: () => void }) => {
    const { run, isBusy } = useAction();
    const cancel = async () => {
        await run(() => api.delete(`/requests/${booking.id}`), 'Booking cancelled.');
        onClose();
    };
    return (
        <Dialog
            title={`Cancel “${booking.title}”?`}
            text={`${formatDay(dayOf(booking.startDate), 'dddd, MMMM D')}, ${formatHours(...slotHours(booking))}. The time opens up for others straight away. You cannot undo this.`}
            confirmLabel="Cancel booking"
            cancelLabel="Keep booking"
            isDangerous
            isBusy={isBusy}
            onConfirm={cancel}
            onClose={onClose}
        />
    );
};

const MyBookings = () => {
    const [params, setParams] = useSearchParams();
    const { data: bookings, error } = useBookings();
    const [hovered, setHovered] = useState<string | null>(null);
    const [picked, setPicked] = useState<string | null>(null);
    const [cancelling, setCancelling] = useState<Booking | null>(null);

    if (!bookings) {
        return (
            <Page title="My bookings">
                <Loading error={error} />
            </Page>
        );
    }

    const tab = TABS.find(({ id }) => id === params.get('tab')) ?? TABS[0];
    const inTab = bookings.filter((booking) => tabOf(booking) === tab.id);
    const isNewestFirst = tab.id === 'past' || tab.id === 'cancelled';
    const days = groupByDay(isNewestFirst ? inTab.reverse() : inTab);
    const marked = hovered ?? picked;

    const openTab = (id: Tab) => setParams(id === 'upcoming' ? {} : { tab: id }, { replace: true });
    const pick = (booking: Booking) => {
        setPicked(booking.id);
        openTab(tabOf(booking));
    };

    return (
        <Page title="My bookings">
            <PageHeader title="My bookings" text="Yours, and ones made for groups you are in.">
                <ButtonLink to="/book" variant="primary" size="large">
                    <PlusIcon size={16} />
                    New booking
                </ButtonLink>
            </PageHeader>

            <BookingCalendar bookings={bookings} marked={marked} onHover={setHovered} onPick={pick} />

            <div role="group" aria-label="Filter bookings" className={styles.tabs}>
                {TABS.map(({ id, label }) => {
                    const count = bookings.filter((booking) => tabOf(booking) === id).length;
                    return (
                        <button
                            key={id}
                            type="button"
                            aria-pressed={id === tab.id}
                            onClick={() => {
                                setPicked(null);
                                openTab(id);
                            }}
                        >
                            {label}
                            {count > 0 && <span className={classNames(id === 'action' && styles.urgent)}>{count}</span>}
                        </button>
                    );
                })}
            </div>

            {days.length === 0 && <Notice title="Nothing here" text={tab.empty} />}
            <div>
                {days.map(([day, items]) => (
                    <section key={day} aria-label={formatDay(day, 'dddd, MMMM D')} className={styles.day}>
                        <div className={styles.date}>
                            <BigDate day={day} format="ddd, MMM" />
                        </div>
                        <div className={styles.items}>
                            {items.map((booking) => (
                                <BookingRow
                                    key={booking.id}
                                    booking={booking}
                                    isMarked={marked === booking.id}
                                    onHover={setHovered}
                                    onCancel={() => setCancelling(booking)}
                                />
                            ))}
                        </div>
                    </section>
                ))}
            </div>

            {cancelling && isOpen(cancelling.status) && (
                <CancelDialog booking={cancelling} onClose={() => setCancelling(null)} />
            )}
        </Page>
    );
};

export default MyBookings;
