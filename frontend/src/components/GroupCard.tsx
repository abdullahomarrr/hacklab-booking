import { ReactNode } from 'react';
import { Group } from '../api/types';
import { bookPath } from '../lib/bookingFlow';
import classNames from '../lib/classNames';
import { plural } from '../lib/people';
import { AvatarStack } from './Avatar';
import { ButtonLink } from './Button';
import styles from './GroupCard.module.css';
import InviteAnswer from './InviteAnswer';
import Label from './Label';

const describeRole = ({ role, invitedBy }: Group) => {
    if (role === 'invited') {
        return invitedBy ? `${invitedBy} invited you` : 'You are invited';
    }
    return role === 'manager' ? 'You manage' : 'Member';
};

const GroupStatus = ({ group }: { group: Group }) => {
    const waiting = group.upcoming.filter((booking) => booking.status === 'pending').length;
    if (waiting > 0) {
        return <span className={styles.waiting}>{plural(waiting, 'booking')} waiting</span>;
    }
    const coming = group.upcoming.length;
    return <span>{coming > 0 ? `${plural(coming, 'booking')} coming up` : 'No upcoming bookings'}</span>;
};

interface GroupCardProps {
    group: Group;
    className?: string;
    isChosen?: boolean;
    onChoose?: () => void; // makes the top half of the card a button
}

const GroupCard = ({ group, className, isChosen, onChoose }: GroupCardProps) => {
    const isInvited = group.role === 'invited';

    const top: ReactNode = (
        <>
            <span className={styles.name}>
                <strong>{group.name}</strong>
                <span>
                    {describeRole(group)} · {plural(group.size, 'member')}
                </span>
            </span>
            {isInvited ? <Label tone="blue">Invite</Label> : <AvatarStack people={group.members} total={group.size} />}
        </>
    );

    return (
        <article className={classNames(styles.card, className)}>
            {onChoose ? (
                <button type="button" className={styles.top} aria-pressed={isChosen} onClick={onChoose}>
                    {top}
                </button>
            ) : (
                <div className={styles.top}>{top}</div>
            )}
            <div className={styles.bottom}>
                {isInvited ? (
                    <div className={styles.answer}>
                        <InviteAnswer group={group} size="small" />
                    </div>
                ) : (
                    <>
                        <GroupStatus group={group} />
                        <ButtonLink size="small" to={bookPath({ group: group.id })}>
                            Book
                        </ButtonLink>
                    </>
                )}
            </div>
        </article>
    );
};

export default GroupCard;
