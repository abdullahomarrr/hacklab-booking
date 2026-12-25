import { CSSProperties, useRef, useState } from 'react';
import { useReviews, useRooms } from '../api/queries';
import { Review } from '../api/types';
import { Avatar } from '../components/Avatar';
import { Button, FillButton } from '../components/Button';
import fieldStyles from '../components/Field.module.css';
import Label, { Tone } from '../components/Label';
import { useMe } from '../components/Layout';
import Notice, { Loading } from '../components/Notice';
import Page, { PageHeader } from '../components/Page';
import ReviewNotes from '../components/ReviewNotes';
import ReviewTimeline from '../components/ReviewTimeline';
import Segmented from '../components/Segmented';
import useReviewActions from '../hooks/useReviewActions';
import { NOTE_LENGTH } from '../lib/bookingRules';
import classNames from '../lib/classNames';
import { plural, shortName } from '../lib/people';
import { describeDecision, describeHistory } from '../lib/review';
import { isApproved } from '../lib/status';
import { dayOf, formatDay, formatHours, formatMoment, slotHours } from '../lib/time';
import styles from './Approvals.module.css';

type Filter = 'all' | 'overlaps' | 'tcard';

const FILTERS: { value: Filter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'overlaps', label: 'Overlaps' },
    { value: 'tcard', label: 'TCard' },
];

const matches = (review: Review, filter: Filter): boolean =>
    filter === 'all' || (filter === 'overlaps' ? review.clashes.length > 0 : review.needsTCard);

const REASONS = [
    'Room is already booked',
    'Need more detail about the event',
    'Too many people for the room',
    'Outside Hacklab hours',
];
const REASON_NOTE_LENGTH = NOTE_LENGTH - 50; // leaves space for the reason in front of it

const isWaiting = (review: Review) => review.status === 'pending';

const describeTag = (review: Review): [string, Tone] => {
    if (!isWaiting(review)) {
        return isApproved(review.status) ? ['Approved', 'green'] : ['Declined', 'red'];
    }
    if (review.clashes.length > 0) {
        return ['Overlap', 'red'];
    }
    return review.needsTCard ? ['TCard', 'amber'] : ['New', 'blue'];
};

const formatWhen = (review: Review) =>
    `${formatDay(dayOf(review.startDate), 'ddd, MMM D')} · ${formatHours(...slotHours(review))}`;

interface QueueProps {
    reviews: Review[];
    chosen: Review | undefined;
    filter: Filter;
    onFilter: (filter: Filter) => void;
    onChoose: (id: string) => void;
}

const Queue = ({ reviews, chosen, filter, onFilter, onChoose }: QueueProps) => {
    const waiting = reviews.filter(isWaiting).length;
    const shown = reviews.filter((review) => matches(review, filter));
    return (
        <section aria-labelledby="queue-title" className={styles.queue}>
            <div className={styles.queueHead}>
                <h2 id="queue-title">{waiting > 0 ? `${waiting} waiting for you` : 'All caught up'}</h2>
                <Segmented label="Filter requests" tone="navy" options={FILTERS} value={filter} onChange={onFilter} />
            </div>
            {shown.length === 0 && <p className={styles.none}>No requests like this right now.</p>}
            <ul className={styles.list}>
                {chosen && (
                    <li
                        aria-hidden="true"
                        className={styles.marker}
                        style={{ '--index': shown.indexOf(chosen) } as CSSProperties}
                    />
                )}
                {shown.map((review) => {
                    const [tag, tone] = describeTag(review);
                    return (
                        <li key={review.id}>
                            <button
                                type="button"
                                className={classNames(styles.row, !isWaiting(review) && styles.isDone)}
                                aria-current={review === chosen}
                                onClick={() => onChoose(review.id)}
                            >
                                <span className={styles.rowLine}>
                                    <strong>{review.title}</strong>
                                    <Label tone={tone}>{tag}</Label>
                                </span>
                                <span className={styles.who}>
                                    {review.author.name} · {review.group?.name ?? 'Just them'}
                                </span>
                                <span className={styles.rowLine}>
                                    <span>{formatWhen(review)}</span>
                                    <span>{review.room.roomName}</span>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
};

interface DecideFormProps {
    review: Review;
    isBusy: boolean;
    onApprove: (note: string) => void;
    onDecline: (reason: string) => void;
}

const DecideForm = ({ review, isBusy, onApprove, onDecline }: DecideFormProps) => {
    const [isDeclining, setIsDeclining] = useState(false);
    const [reason, setReason] = useState<string | null>(null);
    const [note, setNote] = useState('');
    const name = shortName(review.author.name);

    if (isDeclining) {
        const fullReason = [reason, note.trim()].filter(Boolean).join('. ');
        return (
            <div className={classNames(styles.foot, styles.declining)}>
                <div className={styles.ask}>
                    <h3>Why are you declining?</h3>
                    <p>{name} sees this, with a link to pick another time.</p>
                </div>
                <div role="group" aria-label="Reason" className={styles.reasons}>
                    {REASONS.map((option) => (
                        <button
                            key={option}
                            type="button"
                            aria-pressed={option === reason}
                            onClick={() => setReason(option === reason ? null : option)}
                        >
                            {option}
                        </button>
                    ))}
                </div>
                <textarea
                    aria-label="Say more"
                    rows={2}
                    placeholder={reason ? 'Add a note (optional)' : 'Or write your own reason'}
                    className={fieldStyles.input}
                    maxLength={REASON_NOTE_LENGTH}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                />
                <div className={styles.buttons}>
                    <Button variant="quiet" size="large" onClick={() => setIsDeclining(false)}>
                        Cancel
                    </Button>
                    <FillButton disabled={!fullReason || isBusy} onClick={() => onDecline(fullReason)}>
                        Send and decline
                    </FillButton>
                </div>
            </div>
        );
    }

    return (
        <>
            <ReviewNotes review={review} />
            <div className={styles.foot}>
                <label htmlFor="note">
                    Note to {name} <span className={styles.optional}>(optional)</span>
                </label>
                <textarea
                    id="note"
                    rows={2}
                    placeholder="e.g. Please leave the projector on the cart."
                    className={fieldStyles.input}
                    maxLength={REASON_NOTE_LENGTH}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                />
                <div className={styles.buttons}>
                    <Button size="large" disabled={isBusy} onClick={() => setIsDeclining(true)}>
                        Decline
                    </Button>
                    <FillButton disabled={isBusy} onClick={() => onApprove(note.trim())}>
                        {review.clashes.length > 1 && 'Approve and decline the others'}
                        {review.clashes.length === 1 && 'Approve and decline the other'}
                        {review.clashes.length === 0 && 'Approve'}
                    </FillButton>
                </div>
            </div>
        </>
    );
};

interface OutcomeProps {
    review: Review;
    isBusy: boolean;
    onUndo: () => void;
    onNext?: () => void;
}

const Outcome = ({ review, isBusy, onUndo, onNext }: OutcomeProps) => (
    <div role="status" className={classNames(styles.foot, styles.outcome)}>
        <div>
            <h3>{isApproved(review.status) ? 'Approved' : 'Declined'}</h3>
            <p>{describeDecision(review)}</p>
        </div>
        {review.canUndo && (
            <Button variant="quiet" disabled={isBusy} onClick={onUndo}>
                Undo
            </Button>
        )}
        {onNext && <FillButton onClick={onNext}>Next request</FillButton>}
    </div>
);

const ReviewFacts = ({ review }: { review: Review }) => (
    <>
        <div className={styles.person}>
            <Avatar name={review.author.name} size={44} />
            <div>
                <strong>{review.author.name}</strong>
                <span>{describeHistory(review)}</span>
            </div>
            <span>Sent {formatMoment(review.createdAt)}</span>
        </div>
        <div className={styles.what}>
            <h2 id="review-title">{review.title}</h2>
            <p>{review.description}</p>
        </div>
        <dl className={styles.facts}>
            <div>
                <dt>When</dt>
                <dd>{formatWhen(review)}</dd>
            </div>
            <div>
                <dt>People</dt>
                <dd>{plural(review.people, 'person', 'people')}</dd>
            </div>
            <div>
                <dt>Booked as</dt>
                <dd>{review.group?.name ?? 'Just them'}</dd>
            </div>
        </dl>
        <ReviewTimeline review={review} />
    </>
);

/** Shown when a filter matches nothing, or the open request was cancelled or answered by someone else. */
const Gone = ({ isFilterEmpty, onNext }: { isFilterEmpty: boolean; onNext?: () => void }) =>
    isFilterEmpty ? (
        <Notice title="Nothing to show" text="Pick another filter to see the other requests." />
    ) : (
        <Notice title="This request is gone" text="It was cancelled, or someone else answered it.">
            {onNext && <Button onClick={onNext}>Next request</Button>}
        </Notice>
    );

const Approvals = () => {
    const me = useMe();
    const { data: waiting, error } = useReviews();
    const { data: rooms = [] } = useRooms();
    const { approve, decline, undo, isBusy } = useReviewActions();
    const [filter, setFilter] = useState<Filter>('all');
    const [chosenId, setChosenId] = useState<string | null>(null);
    const pane = useRef<HTMLElement>(null);
    // The server only lists what is still waiting. What was decided here stays visible, so it can be undone.
    const [decided, setDecided] = useState<Review[]>([]);

    if (!waiting) {
        return (
            <Page title="Approvals">
                <Loading error={error} />
            </Page>
        );
    }

    // A request that was decided here and changed since is waiting again.
    const settled = decided.filter(
        ({ id, version }) => !waiting.some((review) => review.id === id && review.version !== version),
    );
    const reviews = [...waiting.filter(({ id }) => !settled.some((review) => review.id === id)), ...settled];
    const shown = reviews.filter((review) => matches(review, filter));
    // Once a request is open it stays open, even when an earlier one comes in or this one is taken back.
    if (chosenId === null && shown.length > 0) {
        setChosenId(shown[0].id);
    }
    const chosen = shown.find(({ id }) => id === chosenId);
    const next = shown.find((review) => isWaiting(review) && review !== chosen);
    const names = rooms.filter(({ roomName }) => me.approves.includes(roomName) || me.role === 'admin');

    const choose = (id: string) => {
        setChosenId(id);
        pane.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // it is below the queue on a phone
    };
    const markDecided = (...reviewed: Review[]) =>
        setDecided((earlier) => [
            ...earlier.filter(({ id }) => !reviewed.some((review) => review.id === id)),
            ...reviewed,
        ]);
    const handleApprove = (review: Review, note: string) => {
        const lost = waiting.filter(({ id }) => review.clashes.some((clash) => clash.id === id));
        return approve(review, note, () =>
            markDecided(
                { ...review, status: 'completed', canUndo: true },
                ...lost.map((other): Review => ({ ...other, status: 'denied', canUndo: false })),
            ),
        );
    };
    const handleDecline = (review: Review, reason: string) =>
        decline(review, reason, () => markDecided({ ...review, status: 'denied', canUndo: true }));
    const handleUndo = async (review: Review) => {
        if (await undo(review)) {
            const back = isApproved(review.status) ? [review.id, ...review.clashes.map(({ id }) => id)] : [review.id];
            setDecided((earlier) => earlier.filter(({ id }) => !back.includes(id)));
        }
    };

    return (
        <Page title="Approvals" isFit className={styles.page}>
            <PageHeader
                title="Approvals"
                text={`${
                    names.length === 1 ? `Requests for ${names[0].roomName} · ${names[0].friendlyName}. ` : ''
                }Students hear back as soon as you decide.`}
            >
                {settled.length > 0 && <span className={styles.decided}>{settled.length} decided just now</span>}
            </PageHeader>

            {reviews.length === 0 ? (
                <Notice
                    title="All caught up"
                    text="New requests show up here. We will let you know when one comes in."
                />
            ) : (
                <div className={styles.columns}>
                    <Queue
                        reviews={reviews}
                        chosen={chosen}
                        filter={filter}
                        onFilter={(value) => {
                            setFilter(value);
                            setChosenId(null);
                        }}
                        onChoose={choose}
                    />
                    <section ref={pane} aria-labelledby="review-title" className={styles.pane}>
                        {chosen ? (
                            <div key={chosen.id} className={styles.review}>
                                <ReviewFacts review={chosen} />
                                {isWaiting(chosen) ? (
                                    <DecideForm
                                        review={chosen}
                                        isBusy={isBusy}
                                        onApprove={(note) => handleApprove(chosen, note)}
                                        onDecline={(reason) => handleDecline(chosen, reason)}
                                    />
                                ) : (
                                    <Outcome
                                        review={chosen}
                                        isBusy={isBusy}
                                        onUndo={() => handleUndo(chosen)}
                                        onNext={next && (() => choose(next.id))}
                                    />
                                )}
                            </div>
                        ) : (
                            <Gone isFilterEmpty={shown.length === 0} onNext={next && (() => choose(next.id))} />
                        )}
                    </section>
                </div>
            )}
        </Page>
    );
};

export default Approvals;
