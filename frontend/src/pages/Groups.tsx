import { FormEvent, ReactNode, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useGroups } from '../api/queries';
import { Group, GroupBooking } from '../api/types';
import BigDate from '../components/BigDate';
import { Button, ButtonLink } from '../components/Button';
import Carousel from '../components/Carousel';
import Field from '../components/Field';
import fieldStyles from '../components/Field.module.css';
import GroupCard from '../components/GroupCard';
import GroupDialog, { GroupPlan } from '../components/GroupDialogs';
import GroupMembers from '../components/GroupMembers';
import { PlusIcon } from '../components/icons';
import InviteAnswer from '../components/InviteAnswer';
import Label from '../components/Label';
import { useMe } from '../components/Layout';
import Mascot from '../components/Mascot';
import Notice, { Loading } from '../components/Notice';
import Page, { PageHeader } from '../components/Page';
import useAction from '../hooks/useAction';
import useGlidingNumber from '../hooks/useGlidingNumber';
import { bookPath } from '../lib/bookingFlow';
import { GROUP_NAME_LENGTH } from '../lib/bookingRules';
import classNames from '../lib/classNames';
import { managerOf, plural, shortName } from '../lib/people';
import { describeStatus } from '../lib/status';
import { dayOf, formatClock, formatDay, formatHours, inToronto, slotHours } from '../lib/time';
import styles from './Groups.module.css';

const describeGroup = (group: Group): string => {
    const runBy = managerOf(group.members);
    if (group.role === 'manager') {
        const since = group.createdAt ? ` · Created ${inToronto(group.createdAt).format('MMM YYYY')}` : '';
        return `You manage this group${since}`;
    }
    const role = group.role === 'member' ? 'You are a member' : `${group.invitedBy ?? 'A manager'} invited you`;
    return runBy ? `${role} · Run by ${runBy.name}` : role;
};

const describeSize = (group: Group): string => {
    if (group.role === 'invited') {
        return 'you are invited';
    }
    if (group.invites.length > 0) {
        return `+${group.invites.length} invited`;
    }
    return group.joinedAt ? `you joined ${inToronto(group.joinedAt).format('MMM YYYY')}` : 'including you';
};

const Stats = ({ group }: { group: Group }) => {
    const size = useGlidingNumber(group.size);
    const hours = useGlidingNumber(group.term.hours);
    const next = group.upcoming.at(0);
    return (
        <dl className={styles.stats}>
            <div>
                <dt>Members</dt>
                <dd>
                    <strong>{size}</strong> {describeSize(group)}
                </dd>
            </div>
            <div>
                <dt>Booked this term</dt>
                <dd>
                    <strong>{hours}h</strong> across {plural(group.term.bookings, 'booking')}
                </dd>
            </div>
            <div>
                <dt>Next booking</dt>
                <dd>
                    <strong>{next ? formatDay(dayOf(next.startDate), 'MMM D') : '—'}</strong>{' '}
                    {next ? describeStatus(next)[0].toLowerCase() : 'nothing scheduled'}
                </dd>
            </div>
        </dl>
    );
};

const authorOf = ({ author }: GroupBooking, me: string) => (author.utorid === me ? 'you' : shortName(author.name));

const Upcoming = ({ group, me }: { group: Group; me: string }) => {
    const renderNothing = (action?: ReactNode) => (
        <>
            <Mascot width={72} />
            <span>Nothing booked yet.</span>
            {action}
        </>
    );
    return (
        <div className={styles.upcoming}>
            <h3 className={styles.sectionTitle}>Upcoming</h3>
            {group.upcoming.map((booking) => {
                const [status, tone] = describeStatus(booking);
                const day = dayOf(booking.startDate);
                return (
                    <div key={booking.id} className={styles.upcomingItem}>
                        <BigDate day={day} />
                        <div>
                            <strong>{booking.title}</strong>
                            <p>
                                {formatDay(day, 'dddd')} · {formatClock(...slotHours(booking))} · booked by{' '}
                                {authorOf(booking, me)}
                            </p>
                            <Label tone={tone}>{status}</Label>
                        </div>
                    </div>
                );
            })}
            {group.upcoming.length === 0 &&
                (group.role === 'invited' ? (
                    <div className={styles.nothing}>{renderNothing()}</div>
                ) : (
                    <Link to={bookPath({ group: group.id })} className={styles.nothing}>
                        {renderNothing(<strong>Book for the group</strong>)}
                    </Link>
                ))}
        </div>
    );
};

const Past = ({ group, me }: { group: Group; me: string }) => (
    <div className={styles.past}>
        <h3 className={styles.sectionTitle}>Past bookings</h3>
        {group.past.map((booking) => {
            const [status, tone] = describeStatus(booking);
            return (
                <div key={booking.id} className={styles.pastItem}>
                    <div>
                        <strong>{booking.title}</strong>
                        <small>
                            {formatDay(dayOf(booking.startDate), 'MMM D')} · {formatHours(...slotHours(booking))} ·{' '}
                            {authorOf(booking, me)}
                        </small>
                    </div>
                    <Label tone={tone}>{status}</Label>
                </div>
            );
        })}
    </div>
);

const GroupPanel = ({ group }: { group: Group }) => {
    const me = useMe();
    const [open, setOpen] = useState<{ groupId: string; plan: GroupPlan } | null>(null);
    // This panel moves on to another group when its own disappears, which should never happen to an open dialog.
    const plan = open?.groupId === group.id ? open.plan : null;
    const setPlan = (next: GroupPlan) => setOpen({ groupId: group.id, plan: next });
    const hasOtherManager = group.members.some(({ role, utorid }) => role === 'manager' && utorid !== me.utorid);

    return (
        <section aria-labelledby="group-title" className={styles.panel}>
            <div className={styles.head}>
                <div>
                    <h2 id="group-title">{group.name}</h2>
                    <p>{describeGroup(group)}</p>
                </div>
                <div className={styles.headActions}>
                    {group.role === 'manager' && <Button onClick={() => setPlan({ kind: 'rename' })}>Rename</Button>}
                    {group.role === 'invited' ? (
                        <InviteAnswer group={group} />
                    ) : (
                        <ButtonLink variant="primary" to={bookPath({ group: group.id })} className={styles.bookFor}>
                            Book for {group.name}
                        </ButtonLink>
                    )}
                </div>
            </div>
            <Stats group={group} />
            <div className={styles.columns}>
                <div className={styles.column}>
                    <GroupMembers key={group.id} group={group} me={me.utorid} onPlan={setPlan} />
                </div>
                <div className={styles.column}>
                    <Upcoming group={group} me={me.utorid} />
                    {group.past.length > 0 && <Past group={group} me={me.utorid} />}
                    <div className={styles.foot}>
                        {group.role === 'invited' && `Joining lets you book for ${group.name} and see its bookings.`}
                        {(group.role === 'member' || (group.role === 'manager' && hasOtherManager)) && (
                            <Button size="small" variant="dangerText" onClick={() => setPlan({ kind: 'leave' })}>
                                Leave group…
                            </Button>
                        )}
                        {group.role === 'manager' && (
                            <Button size="small" variant="dangerText" onClick={() => setPlan({ kind: 'delete' })}>
                                Delete group…
                            </Button>
                        )}
                    </div>
                </div>
            </div>
            {plan && <GroupDialog group={group} plan={plan} me={me.utorid} onClose={() => setOpen(null)} />}
        </section>
    );
};

interface NewGroupFormProps {
    onCreated: (id: string) => void;
    onClose: () => void;
}

const NewGroupForm = ({ onCreated, onClose }: NewGroupFormProps) => {
    const { run, isBusy } = useAction();
    const [name, setName] = useState('');
    const submit = async (event: FormEvent) => {
        event.preventDefault();
        let id = '';
        const create = async () => ({ id } = await api.post<{ id: string }>('/groups', { name }));
        if (name.trim() && (await run(create, `${name.trim()} is ready. Invite your teammates next.`))) {
            onCreated(id);
        }
    };
    return (
        <form className={styles.create} onSubmit={submit}>
            <Field id="new-group" label="Group name">
                <input
                    id="new-group"
                    autoFocus
                    autoComplete="off"
                    placeholder="e.g. CSC309 project team"
                    className={fieldStyles.input}
                    maxLength={GROUP_NAME_LENGTH}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                />
            </Field>
            <Button type="submit" size="large" variant="primary" disabled={!name.trim() || isBusy}>
                Create
            </Button>
            <Button size="large" variant="ghost" onClick={onClose}>
                Never mind
            </Button>
        </form>
    );
};

const Groups = () => {
    const [params, setParams] = useSearchParams();
    const { data: groups, error } = useGroups();
    const [isCreating, setIsCreating] = useState(false);

    if (!groups) {
        return (
            <Page title="Groups">
                <Loading error={error} />
            </Page>
        );
    }

    const choose = (id: string) => setParams({ group: id }, { replace: true });
    const index = Math.max(
        0,
        groups.findIndex(({ id }) => id === params.get('group')),
    );
    const chosen = groups.at(index);

    return (
        <Page title="Groups" isFit className={styles.page}>
            <PageHeader
                title="Groups"
                text="Optional. Use a group when teammates should see and manage the same bookings."
            >
                <Button size="large" variant="primary" onClick={() => setIsCreating(!isCreating)}>
                    <PlusIcon size={16} />
                    New group
                </Button>
            </PageHeader>

            {isCreating && (
                <NewGroupForm
                    onClose={() => setIsCreating(false)}
                    onCreated={(id) => {
                        setIsCreating(false);
                        choose(id);
                    }}
                />
            )}

            {chosen ? (
                <>
                    <Carousel
                        label="Your groups"
                        items={groups}
                        getKey={(group) => group.id}
                        index={index}
                        onChoose={(next) => choose(groups[next].id)}
                        visible={3}
                        gap={16}
                    >
                        {(group) => (
                            <GroupCard
                                group={group}
                                isChosen={group === chosen}
                                onChoose={() => choose(group.id)}
                                className={classNames(
                                    styles.card,
                                    group.role === 'invited' && styles.invited,
                                    group === chosen && styles.chosen,
                                )}
                            />
                        )}
                    </Carousel>
                    <GroupPanel group={chosen} />
                </>
            ) : (
                <Notice title="No groups yet" text="You can book on your own, or create a group for your team." />
            )}
        </Page>
    );
};

export default Groups;
