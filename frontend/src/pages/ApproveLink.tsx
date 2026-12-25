import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useReview } from '../api/queries';
import { Review } from '../api/types';
import { Button, ButtonLink } from '../components/Button';
import DayColumn from '../components/DayColumn';
import fieldStyles from '../components/Field.module.css';
import { useMe } from '../components/Layout';
import Mascot from '../components/Mascot';
import { Loading } from '../components/Notice';
import ReviewNotes from '../components/ReviewNotes';
import useReviewActions from '../hooks/useReviewActions';
import { NOTE_LENGTH } from '../lib/bookingRules';
import classNames from '../lib/classNames';
import { plural, shortName } from '../lib/people';
import { isApproved } from '../lib/status';
import { dayOf, formatDay, formatHours, isPast, slotHours } from '../lib/time';
import styles from './ApproveLink.module.css';

const Schedule = ({ review }: { review: Review }) => (
    <section aria-label="Room schedule" className={styles.day}>
        <div>
            <h2>{formatHours(...slotHours(review))}</h2>
            <p>
                {formatDay(dayOf(review.startDate), 'dddd, MMMM D')}
                <br />
                {review.room.friendlyName}, {review.room.roomName}
            </p>
        </div>
        <DayColumn
            booked={review.booked}
            request={review}
            requestLabel="This request"
            hourStep={4}
            className={styles.column}
        />
    </section>
);

const RequestFacts = ({ review }: { review: Review }) => (
    <>
        <div>
            <p className={styles.from}>
                Booking request from {review.author.name}
                {review.group && ` for ${review.group.name}`}
            </p>
            <h1>{review.title}</h1>
        </div>
        <p className={styles.purpose}>{review.description}</p>
        <dl className={styles.facts}>
            <div>
                <dt>People</dt>
                <dd>
                    {review.room.capacity
                        ? `${review.people} of ${review.room.capacity} seats`
                        : plural(review.people, 'person', 'people')}
                </dd>
            </div>
            <div>
                <dt>Schedule</dt>
                <dd>
                    {review.clashes.length > 0
                        ? `Overlaps ${plural(review.clashes.length, 'other request')}`
                        : 'No conflicts'}
                </dd>
            </div>
            <div>
                <dt>TCard</dt>
                <dd>{review.needsTCard ? 'Needs access first' : 'Nothing needed'}</dd>
            </div>
        </dl>
    </>
);

/** Where to go after deciding. */
const useNextStep = () => {
    const { waitingForReview } = useMe();
    return waitingForReview > 0 ? `Review the other ${waitingForReview}` : 'Go to approvals';
};

interface OutcomeProps {
    review: Review;
    isBusy: boolean;
    onUndo: () => void;
}

/** What was decided, for whoever opens the link afterwards. */
const Outcome = ({ review, isBusy, onUndo }: OutcomeProps) => {
    const nextStep = useNextStep();
    const by = review.decidedBy ? ` by ${review.decidedBy}` : '';
    const describe = (): [title: string, text: string] => {
        if (review.status === 'cancelled') {
            return ['Cancelled', 'This booking was cancelled, so there is nothing left to do.'];
        }
        if (isApproved(review.status)) {
            return [`Approved${by}`, `${shortName(review.author.name)} has been told.`];
        }
        if (review.status === 'denied') {
            return [
                `Declined${by}`,
                review.reason ? `${shortName(review.author.name)} was told: ${review.reason}` : 'No reason was given.',
            ];
        }
        return ['Too late', 'The time for this request has already passed.'];
    };
    const [title, text] = describe();
    return (
        <div role="status" className={styles.foot}>
            <div className={styles.outcome}>
                <strong>{title}</strong>
                <p>{text}</p>
            </div>
            <div className={styles.buttons}>
                <ButtonLink variant="primary" to="/approvals">
                    {nextStep}
                </ButtonLink>
                {review.canUndo && (
                    <Button disabled={isBusy} onClick={onUndo}>
                        Undo
                    </Button>
                )}
            </div>
        </div>
    );
};

const Celebration = ({ review, isBusy, onUndo }: OutcomeProps) => {
    const nextStep = useNextStep();
    return (
        <div role="status" className={styles.done}>
            <div className={styles.mascot}>
                <Mascot width={132} />
            </div>
            <div className={styles.said}>
                <h1>You are all set</h1>
                <p>{shortName(review.author.name)} knows it is approved. You can close this tab now.</p>
            </div>
            <div className={styles.after}>
                <Link to="/approvals">{nextStep}</Link>
                <button type="button" disabled={isBusy} onClick={onUndo}>
                    Undo approval
                </button>
            </div>
        </div>
    );
};

interface DecideProps {
    review: Review;
    isBusy: boolean;
    startsDeclining: boolean;
    onApprove: () => void;
    onDecline: (reason: string) => void;
}

const Decide = ({ review, isBusy, startsDeclining, onApprove, onDecline }: DecideProps) => {
    const [isDeclining, setIsDeclining] = useState(startsDeclining);
    const [reason, setReason] = useState('');

    if (!isDeclining) {
        return (
            <>
                <ReviewNotes review={review} />
                <div className={styles.foot}>
                    <div className={styles.buttons}>
                        <Button variant="primary" disabled={isBusy} onClick={onApprove}>
                            Approve
                        </Button>
                        <Button disabled={isBusy} onClick={() => setIsDeclining(true)}>
                            Decline
                        </Button>
                    </div>
                </div>
            </>
        );
    }
    return (
        <div className={styles.foot}>
            <label htmlFor="reason">Reason for declining</label>
            <textarea
                id="reason"
                autoFocus
                rows={2}
                placeholder={`${shortName(review.author.name)} will see this. Suggest another time if you can.`}
                className={fieldStyles.input}
                maxLength={NOTE_LENGTH}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
            />
            <div className={styles.buttons}>
                <Button variant="primary" disabled={!reason.trim() || isBusy} onClick={() => onDecline(reason.trim())}>
                    Decline request
                </Button>
                <Button onClick={() => setIsDeclining(false)}>Back</Button>
            </div>
        </div>
    );
};

/** The page behind the link in an approver's email: one request, decided in one click. */
const ApproveLink = ({ isDeclining = false }: { isDeclining?: boolean }) => {
    const { id = '' } = useParams();
    const me = useMe();
    const { data: review, error } = useReview(id);
    const { approve, decline, undo, isBusy } = useReviewActions();
    const [isJustApproved, setIsJustApproved] = useState(false);

    useEffect(() => {
        document.title = 'Booking request · Hacklab';
    }, []);

    if (!review) {
        return <Loading error={error} />;
    }

    const handleApprove = () => approve(review, '', () => setIsJustApproved(true));
    const handleUndo = async () => {
        if (await undo(review)) {
            setIsJustApproved(false);
        }
    };
    const canDecide = review.status === 'pending' && !isPast(review.startDate);

    return (
        <main className={styles.page}>
            <div className={styles.frame}>
                <header className={styles.header}>
                    <Link to="/" className={styles.logo}>
                        <Mascot width={44} />
                        Hacklab
                    </Link>
                    <span>Signed in as {me.name}</span>
                </header>
                <div className={classNames(styles.card, isJustApproved && styles.approved)}>
                    <Schedule review={review} />
                    <section className={styles.request}>
                        <RequestFacts review={review} />
                        {!isJustApproved && !canDecide && (
                            <Outcome review={review} isBusy={isBusy} onUndo={handleUndo} />
                        )}
                        {!isJustApproved && canDecide && (
                            <Decide
                                review={review}
                                isBusy={isBusy}
                                startsDeclining={isDeclining}
                                onApprove={handleApprove}
                                onDecline={(reason) => decline(review, reason)}
                            />
                        )}
                    </section>
                    {isJustApproved && <Celebration review={review} isBusy={isBusy} onUndo={handleUndo} />}
                </div>
            </div>
        </main>
    );
};

export default ApproveLink;
