import { useState } from 'react';
import { api } from '../api/client';
import { Group, GroupMember } from '../api/types';
import useAction from '../hooks/useAction';
import { GROUP_NAME_LENGTH } from '../lib/bookingRules';
import { shortName } from '../lib/people';
import Dialog from './Dialog';
import Field from './Field';
import fieldStyles from './Field.module.css';

/** What someone is about to do to a group. Everything here asks first. */
export type GroupPlan =
    | { kind: 'rename' }
    | { kind: 'delete' | 'leave' }
    | { kind: 'remove' | 'promote' | 'demote'; member: GroupMember };

interface GroupDialogProps {
    group: Group;
    plan: GroupPlan;
    me: string;
    onClose: () => void;
}

const RenameDialog = ({ group, onClose }: Pick<GroupDialogProps, 'group' | 'onClose'>) => {
    const { run, isBusy } = useAction();
    const [name, setName] = useState(group.name);
    const rename = async () => {
        if (await run(() => api.put(`/groups/${group.id}`, { name }), 'Group renamed.')) {
            onClose();
        }
    };
    return (
        <Dialog
            title="Rename group"
            confirmLabel="Rename"
            isBusy={isBusy}
            canConfirm={name.trim() !== '' && name.trim() !== group.name}
            onConfirm={rename}
            onClose={onClose}
        >
            <Field id="group-name" label="Group name">
                <input
                    id="group-name"
                    autoFocus
                    autoComplete="off"
                    className={fieldStyles.input}
                    maxLength={GROUP_NAME_LENGTH}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                />
            </Field>
        </Dialog>
    );
};

/** The words and the request for every plan that only needs a yes. */
const describePlan = (group: Group, plan: Exclude<GroupPlan, { kind: 'rename' }>, me: string) => {
    const path = `/groups/${group.id}`;
    switch (plan.kind) {
        case 'delete':
            return {
                title: `Delete “${group.name}”?`,
                text: 'Its upcoming bookings are cancelled and everyone loses access. You cannot undo this.',
                confirmLabel: 'Delete group',
                done: 'Group deleted.',
                change: () => api.delete(path),
            };
        case 'leave':
            return {
                title: `Leave “${group.name}”?`,
                text: 'You will stop seeing its bookings. A manager has to invite you to come back.',
                confirmLabel: 'Leave group',
                done: `You left ${group.name}.`,
                change: () => api.delete(`${path}/members/${me}`),
            };
        case 'remove':
            return {
                title: `Remove ${plan.member.name}?`,
                text: `They will stop seeing the bookings of ${group.name}. You can invite them again later.`,
                confirmLabel: 'Remove',
                done: `${shortName(plan.member.name)} was removed.`,
                change: () => api.delete(`${path}/members/${plan.member.utorid}`),
            };
        case 'promote':
            return {
                title: `Make ${plan.member.name} a manager?`,
                text: 'Managers can change any booking of the group, invite and remove people, and delete the group.',
                confirmLabel: 'Make manager',
                done: `${shortName(plan.member.name)} is now a manager.`,
                change: () => api.put(`${path}/members/${plan.member.utorid}`, { role: 'manager' }),
            };
        case 'demote':
            return {
                title: `Make ${plan.member.name} a regular member?`,
                text: 'They stay in the group, but can no longer manage it.',
                confirmLabel: 'Make member',
                done: `${shortName(plan.member.name)} is now a member.`,
                change: () => api.put(`${path}/members/${plan.member.utorid}`, { role: 'member' }),
            };
    }
};

const ConfirmDialog = ({
    group,
    plan,
    me,
    onClose,
}: GroupDialogProps & { plan: Exclude<GroupPlan, { kind: 'rename' }> }) => {
    const { run, isBusy } = useAction();
    const { title, text, confirmLabel, done, change } = describePlan(group, plan, me);
    return (
        <Dialog
            title={title}
            text={text}
            confirmLabel={confirmLabel}
            isDangerous={plan.kind === 'delete' || plan.kind === 'leave' || plan.kind === 'remove'}
            isBusy={isBusy}
            onConfirm={async () => {
                await run(change, done);
                onClose();
            }}
            onClose={onClose}
        />
    );
};

const GroupDialog = ({ group, plan, me, onClose }: GroupDialogProps) =>
    plan.kind === 'rename' ? (
        <RenameDialog group={group} onClose={onClose} />
    ) : (
        <ConfirmDialog group={group} plan={plan} me={me} onClose={onClose} />
    );

export default GroupDialog;
