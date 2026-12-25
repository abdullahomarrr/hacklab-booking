import { FormEvent, useState } from 'react';
import { api } from '../api/client';
import { Group, GroupMember } from '../api/types';
import useAction from '../hooks/useAction';
import { capitalize, plural } from '../lib/people';
import { formatAgo, inToronto } from '../lib/time';
import { Avatar } from './Avatar';
import { Button } from './Button';
import fieldStyles from './Field.module.css';
import { GroupPlan } from './GroupDialogs';
import { CloseIcon } from './icons';
import styles from './GroupMembers.module.css';
import Label from './Label';
import { useToast } from './Toast';

const SHOWN_MEMBERS = 4;

const describeBookings = ({ bookings }: GroupMember): string =>
    bookings > 0 ? `booked ${plural(bookings, 'time')} this term` : 'no bookings this term';

const describeMember = (member: GroupMember, group: Group, me: string): string => {
    if (group.role === 'invited' && member.name === group.invitedBy) {
        return 'Invited you';
    }
    if (group.role !== 'invited' && (member.utorid === me || member.role === 'manager')) {
        return member.email ?? '';
    }
    return group.role === 'manager' && member.joinedAt
        ? `Joined ${inToronto(member.joinedAt).format('MMM D')} · ${describeBookings(member)}`
        : capitalize(describeBookings(member));
};

interface InviteResult {
    name: string;
    wasTold: boolean;
}

/** Someone known only by a UTORid has no address we can write to until they sign in. */
const describeInvite = ({ name, wasTold }: InviteResult): string =>
    wasTold ? `${name} was invited.` : `${name} is invited, and will see it the first time they sign in here.`;

const useInvite = () => {
    const toast = useToast();
    const { run, isBusy } = useAction();
    const send = (request: () => Promise<InviteResult>) =>
        run(async () => toast.success(describeInvite(await request())));
    return { run, send, isBusy };
};

const OpenInvite = ({ group, invite }: { group: Group; invite: Group['invites'][number] }) => {
    const { run, send, isBusy } = useInvite();
    const path = `/groups/${group.id}/invites/${invite.id}`;
    return (
        <div className={styles.member}>
            <span className={styles.placeholder} aria-hidden="true">
                {invite.invitee.slice(0, 2).toUpperCase()}
            </span>
            <span className={styles.memberText}>
                <strong>{invite.invitee}</strong>
                <span>Invited {formatAgo(invite.createdAt)} · has not joined yet</span>
            </span>
            <Button
                variant="quiet"
                size="small"
                className={styles.resend}
                disabled={isBusy}
                onClick={() => send(() => api.post<InviteResult>(`${path}/resend`))}
            >
                Resend
            </Button>
            <button
                type="button"
                className={styles.iconButton}
                aria-label={`Take back the invite for ${invite.invitee}`}
                title="Take back invite"
                disabled={isBusy}
                onClick={() => run(() => api.delete(path), 'Invite taken back.')}
            >
                <CloseIcon size={15} />
            </button>
        </div>
    );
};

const InviteForm = ({ group }: { group: Group }) => {
    const { send, isBusy } = useInvite();
    const [invitee, setInvitee] = useState('');
    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (invitee.trim() && (await send(() => api.post(`/groups/${group.id}/invites`, { invitee })))) {
            setInvitee('');
        }
    };
    return (
        <form className={styles.invite} onSubmit={submit}>
            <input
                aria-label="Invite by UTORid or UofT email"
                placeholder="Invite by UTORid or UofT email"
                autoComplete="off"
                maxLength={100}
                className={fieldStyles.input}
                value={invitee}
                onChange={(event) => setInvitee(event.target.value)}
            />
            <Button type="submit" variant="primary" disabled={!invitee.trim() || isBusy}>
                Invite
            </Button>
        </form>
    );
};

interface MemberRowProps {
    member: GroupMember;
    group: Group;
    me: string;
    onPlan: (plan: GroupPlan) => void;
}

const MemberRow = ({ member, group, me, onPlan }: MemberRowProps) => {
    const isMe = member.utorid === me;
    const isManager = member.role === 'manager';
    return (
        <div className={styles.member}>
            <Avatar name={member.name} size={36} />
            <span className={styles.memberText}>
                <strong>
                    {member.name}
                    {isMe && ' (you)'}
                </strong>
                <span>{describeMember(member, group, me)}</span>
            </span>
            {group.role === 'manager' && !isMe && (
                <span className={styles.memberActions}>
                    <Button size="small" onClick={() => onPlan({ kind: isManager ? 'demote' : 'promote', member })}>
                        {isManager ? 'Make member' : 'Make manager'}
                    </Button>
                    <button
                        type="button"
                        className={styles.iconButton}
                        aria-label={`Remove ${member.name}`}
                        title={`Remove ${member.name}`}
                        onClick={() => onPlan({ kind: 'remove', member })}
                    >
                        <CloseIcon size={15} />
                    </button>
                </span>
            )}
            {isManager && <Label tone="green">Manager</Label>}
        </div>
    );
};

const MEMBERS_NOTE = {
    manager: 'Everyone can book for the group',
    member: 'Only managers can add people',
    invited: 'Join to see everyone',
};

const GroupMembers = ({ group, me, onPlan }: Omit<MemberRowProps, 'member'>) => {
    const [isExpanded, setIsExpanded] = useState(false);
    const isShort = isExpanded || group.members.length <= SHOWN_MEMBERS + 1;
    const members = isShort ? group.members : group.members.slice(0, SHOWN_MEMBERS);
    const hidden = group.size - members.length;

    return (
        <div>
            <div className={styles.titleRow}>
                <h3 className={styles.sectionTitle}>Members</h3>
                <span>{MEMBERS_NOTE[group.role]}</span>
            </div>
            {members.map((member) => (
                <MemberRow key={member.utorid} member={member} group={group} me={me} onPlan={onPlan} />
            ))}
            {hidden > 0 && (
                <div className={styles.member}>
                    <span className={styles.placeholder} aria-hidden="true">
                        +{hidden}
                    </span>
                    <span className={styles.memberText}>
                        <strong>{plural(hidden, 'more member')}</strong>
                    </span>
                    {group.role !== 'invited' && (
                        <Button variant="quiet" size="small" onClick={() => setIsExpanded(true)}>
                            See everyone
                        </Button>
                    )}
                </div>
            )}
            {group.invites.map((invite) => (
                <OpenInvite key={invite.id} group={group} invite={invite} />
            ))}
            {group.role === 'manager' && <InviteForm group={group} />}
        </div>
    );
};

export default GroupMembers;
