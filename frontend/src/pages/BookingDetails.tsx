import { FormEvent, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useBookings, useGroups, useRooms, useSchedule } from '../api/queries';
import { Booking, Group, Profile, Room, ScheduleItem, Slot } from '../api/types';
import { FillButton } from '../components/Button';
import DayColumn from '../components/DayColumn';
import Field, { RequiredMark } from '../components/Field';
import fieldStyles from '../components/Field.module.css';
import GroupPicker from '../components/GroupPicker';
import { ArrowLeftIcon, CardIcon, ShieldIcon } from '../components/icons';
import { useMe } from '../components/Layout';
import { Loading } from '../components/Notice';
import Page from '../components/Page';
import PeopleCounter from '../components/PeopleCounter';
import Segmented from '../components/Segmented';
import Stepper from '../components/Stepper';
import useAction from '../hooks/useAction';
import { BookingChoice, bookPath, clearDraft, Draft, loadDraft, readChoice, saveDraft } from '../lib/bookingFlow';
import {
    CLOSE_HOUR,
    DEFAULT_HOURS,
    DESCRIPTION_LENGTH,
    FALLBACK_CAPACITY,
    OPEN_HOUR,
    TITLE_LENGTH,
} from '../lib/bookingRules';
import classNames from '../lib/classNames';
import hasText from '../lib/hasText';
import { listNames } from '../lib/people';
import { canBook, getStartTimes, onDay } from '../lib/schedule';
import { canChange } from '../lib/status';
import { atHour, dayOf, formatDay, formatHours, hourOf, today } from '../lib/time';
import styles from './BookingDetails.module.css';

const WHO = [
    { value: 'me', label: 'Just me', note: 'Friends can come along' },
    { value: 'group', label: 'One of my groups', note: 'Members can manage it' },
];

interface SummaryProps {
    room: Room;
    me: Profile;
    request: Slot;
    items: ScheduleItem[];
    isChange: boolean;
    isTaken: boolean;
    backTo: string;
}

const Summary = ({ room, me, request, items, isChange, isTaken, backTo }: SummaryProps) => {
    const day = dayOf(request.startDate);
    const from = hourOf(request.startDate);
    const to = from + (new Date(request.endDate).getTime() - new Date(request.startDate).getTime()) / 3_600_000;
    return (
        <aside aria-label="Your request" className={styles.summary}>
            <div className={styles.summaryHead}>
                <Link to={backTo} className={styles.back} aria-label="Back to pick a time" title="Back">
                    <ArrowLeftIcon />
                </Link>
                {isChange ? 'You are moving this to' : 'You are requesting'}
                <Link to={backTo} className={styles.changeLink}>
                    Change
                </Link>
            </div>
            <div className={styles.when}>
                <h2>{formatHours(from, to)}</h2>
                <p>
                    {formatDay(day, 'dddd, MMMM D')} · {room.friendlyName}, {room.roomName}
                </p>
            </div>
            {isTaken && (
                <p className={styles.taken} role="alert">
                    {onDay(items, day).some((item) => item.isMine && item.startDate === request.startDate) ? (
                        <>
                            You already asked for this time. <Link to="/bookings">See my bookings</Link>
                        </>
                    ) : (
                        <>
                            This time is no longer free. <Link to={backTo}>Pick another one</Link>
                        </>
                    )}
                </p>
            )}
            <DayColumn
                booked={onDay(items, day).filter((item) => item.isApproved)}
                request={request}
                requestLabel="Your request"
            />
            <ul className={styles.facts}>
                <li>
                    <ShieldIcon />
                    <span>
                        Goes to {listNames(room.approvers)}.{' '}
                        {room.approvers.length > 1 && 'Whoever answers first decides, '}
                        {room.approvers.length > 1 ? 'usually within a day.' : 'Usually answered within a day.'}
                    </span>
                </li>
                {room.needTCardAccess && (
                    <li>
                        <CardIcon />
                        <span>
                            {me.roomAccess.includes(room.roomName)
                                ? 'Your TCard already opens this room.'
                                : 'Your TCard cannot open this room yet. We ask for access once you are approved.'}
                        </span>
                    </li>
                )}
            </ul>
        </aside>
    );
};

interface DetailsFormProps {
    room: Room;
    groups: Group[];
    start: Draft;
    changeId?: string;
    rulesPath: string;
    canSend: boolean;
    isBusy: boolean;
    onSend: (draft: Draft) => void;
}

const DetailsForm = ({ room, groups, start, changeId, rulesPath, canSend, isBusy, onSend }: DetailsFormProps) => {
    const max = room.capacity ?? FALLBACK_CAPACITY;
    const [draft, setDraft] = useState<Draft>({ ...start, people: Math.min(start.people, max) });
    const [isForGroup, setIsForGroup] = useState(start.groupId !== null);
    const [isGliding, setIsGliding] = useState(false);
    const [acceptsRules, setAcceptsRules] = useState(false);

    const update = (changes: Partial<Draft>, glide = false) => {
        const next = { ...draft, ...changes };
        setIsGliding(glide);
        setDraft(next);
        saveDraft(next, changeId);
    };
    const pickGroup = (group: Group) => update({ groupId: group.id, people: Math.min(group.size, max) }, true);
    const pickWho = (who: string) => {
        setIsForGroup(who === 'group');
        if (who === 'me') {
            update({ groupId: null });
        } else if (groups.length > 0) {
            pickGroup(groups[0]);
        }
    };

    // Someone can be removed from a group while they are typing.
    const groupIndex = groups.findIndex((group) => group.id === draft.groupId);
    const isComplete =
        hasText(draft.title) &&
        hasText(draft.description) &&
        (!isForGroup || groupIndex !== -1) &&
        draft.people > 0 &&
        acceptsRules;
    const canSubmit = isComplete && canSend && !isBusy;

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (canSubmit) {
            onSend(draft);
        }
    };

    return (
        <form aria-labelledby="form-title" className={styles.form} onSubmit={submit} noValidate>
            <h1 id="form-title">Tell the approver about it</h1>
            <Field
                id="title"
                label="Title"
                isRequired
                count={`${draft.title.length} / ${TITLE_LENGTH}`}
                note="Shown on the room calendar to everyone."
            >
                <input
                    id="title"
                    required
                    autoComplete="off"
                    className={classNames(fieldStyles.input, styles.title)}
                    maxLength={TITLE_LENGTH}
                    value={draft.title}
                    onChange={(event) => update({ title: event.target.value })}
                />
            </Field>
            <Field
                id="why"
                label="What is it for?"
                isRequired
                note="Only approvers see this. A sentence or two is plenty."
                className={styles.why}
            >
                <textarea
                    id="why"
                    required
                    rows={3}
                    className={fieldStyles.input}
                    maxLength={DESCRIPTION_LENGTH}
                    value={draft.description}
                    onChange={(event) => update({ description: event.target.value })}
                />
            </Field>
            <div className={styles.who}>
                <div className={styles.whoHead}>
                    <strong>
                        Who is booking?
                        <RequiredMark />
                    </strong>
                    {isForGroup && groups.length > 1 && groupIndex !== -1 && (
                        <span aria-live="polite">
                            Group {groupIndex + 1} of {groups.length}
                        </span>
                    )}
                </div>
                <Segmented
                    label="Who is booking?"
                    options={WHO}
                    value={isForGroup ? 'group' : 'me'}
                    onChange={pickWho}
                    className={styles.whoSwitch}
                />
                {isForGroup && <GroupPicker groups={groups} value={draft.groupId} onChange={pickGroup} />}
            </div>
            <PeopleCounter
                value={draft.people}
                max={max}
                isGliding={isGliding}
                onChange={(people) => update({ people })}
            />
            <div className={styles.foot}>
                <label className={styles.rules}>
                    <input
                        type="checkbox"
                        required
                        checked={acceptsRules}
                        onChange={(event) => setAcceptsRules(event.target.checked)}
                    />
                    <span>
                        I will follow the <Link to={rulesPath}>room rules</Link>
                        <RequiredMark />
                    </span>
                </label>
                <FillButton type="submit" className={styles.send} disabled={!canSubmit}>
                    {isBusy ? 'Sending…' : 'Send request'}
                </FillButton>
            </div>
        </form>
    );
};

/** Reads the picked time from the address. Returns null when it is missing or makes no sense. */
const getRequest = ({ start, hours = DEFAULT_HOURS }: BookingChoice): Slot | null => {
    const startDate = new Date(start ?? '');
    if (Number.isNaN(startDate.getTime())) {
        return null;
    }
    const hour = hourOf(startDate);
    const isOnTheHour = atHour(dayOf(startDate), hour).getTime() === startDate.getTime();
    if (!canBook(dayOf(startDate)) || !isOnTheHour || hour < OPEN_HOUR || hour + hours > CLOSE_HOUR) {
        return null;
    }
    const endDate = new Date(startDate.getTime() + hours * 3_600_000);
    return { startDate: startDate.toISOString(), endDate: endDate.toISOString() };
};

/** Where the form starts: what was typed earlier, then the booking being changed, then an empty form. */
const getStartingDraft = (choice: BookingChoice, change: Booking | undefined, groups: Group[]): Draft => {
    const group = groups.find(({ id }) => id === choice.group);
    const draft: Draft = loadDraft(choice.change) ?? {
        title: change?.title ?? '',
        description: change?.description ?? '',
        people: change?.people ?? 1,
        groupId: change?.group?.id ?? null,
    };
    // The Book button of a group wins over what was picked before, but not over what is picked after.
    if (group && draft.linkedGroup !== group.id) {
        return { ...draft, people: group.size, groupId: group.id, linkedGroup: group.id };
    }
    // A group may have been left or deleted since the draft was saved.
    return groups.some(({ id }) => id === draft.groupId) ? draft : { ...draft, groupId: null };
};

/** Step 2: say what the booking is for, and send it. */
const BookingDetails = () => {
    const me = useMe();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const { run, isBusy } = useAction();
    const choice = readChoice(params);
    const request = getRequest(choice);
    const day = request && dayOf(request.startDate);

    const { data: rooms, error: roomsError } = useRooms();
    const { data: groups, error: groupsError } = useGroups();
    const { data: bookings, error: bookingsError } = useBookings();
    const { data: schedule } = useSchedule(
        day ? choice.room : undefined,
        atHour(day ?? today(), 0),
        atHour(day ?? today(), 23),
    );

    if (!rooms || !groups || !bookings) {
        return (
            <Page title="Booking details">
                <Loading error={roomsError ?? groupsError ?? bookingsError} />
            </Page>
        );
    }
    const room = rooms.find(({ roomName }) => roomName === choice.room);
    const change = bookings.find(({ id }) => id === choice.change);
    if (!request || !day || !room || (choice.change && !(change && canChange(change)))) {
        return <Navigate to="/book" replace />;
    }

    const { hours = DEFAULT_HOURS } = choice;
    const backTo = bookPath({ ...choice, start: undefined, day, hours });
    const joined = groups.filter((group) => group.role !== 'invited');
    const items = (schedule ?? []).filter((item) => item.id !== choice.change);
    const isTaken = !isBusy && !getStartTimes(items, day, hours).some(({ hour }) => hour === hourOf(request.startDate));

    const send = async ({ title, description, people, groupId }: Draft) => {
        const what = { title, description, people, groupId };
        const body = { ...what, roomName: room.roomName, startDate: request.startDate, hours, acceptsRules: true };
        let sent: Booking | undefined;
        await run(async () => {
            sent = change
                ? await api.put<Booking>(`/requests/${change.id}`, body)
                : await api.post<Booking>('/requests', body);
        });
        if (sent) {
            clearDraft(choice.change);
            navigate(`/book/sent/${sent.id}`, { replace: true });
        }
    };

    return (
        <Page title="Booking details" isFit className={styles.page}>
            <Stepper current={1} backTo={backTo} />
            <div className={styles.panel}>
                <Summary
                    room={room}
                    me={me}
                    request={request}
                    items={items}
                    isChange={change !== undefined}
                    isTaken={isTaken}
                    backTo={backTo}
                />
                <DetailsForm
                    room={room}
                    groups={joined}
                    start={getStartingDraft(choice, change, joined)}
                    changeId={choice.change}
                    rulesPath={backTo}
                    canSend={!isTaken}
                    isBusy={isBusy}
                    onSend={send}
                />
            </div>
        </Page>
    );
};

export default BookingDetails;
