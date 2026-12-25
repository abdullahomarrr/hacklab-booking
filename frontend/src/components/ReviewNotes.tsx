import { Review } from '../api/types';
import classNames from '../lib/classNames';
import { shortName } from '../lib/people';
import { describeClashes } from '../lib/review';
import styles from './ReviewNotes.module.css';

/** What an approver should know before deciding: clashes with other requests, and missing TCard access. */
const ReviewNotes = ({ review }: { review: Review }) => {
    const clash = describeClashes(review);
    const name = shortName(review.author.name);
    const { roomName } = review.room;
    return (
        <>
            {clash && (
                <div role="note" className={classNames(styles.note, styles.clash)}>
                    <h3>{clash.title}</h3>
                    <p>{clash.text}</p>
                </div>
            )}
            {review.needsTCard && (
                <div role="note" className={classNames(styles.note, styles.tcard)}>
                    <h3>{name} needs TCard access first</h3>
                    <p>
                        {name} cannot open {roomName} yet. If you approve this, we will also ask the TCard office to add
                        access.
                    </p>
                </div>
            )}
        </>
    );
};

export default ReviewNotes;
