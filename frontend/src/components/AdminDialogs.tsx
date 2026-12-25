import { useState } from 'react';
import { api } from '../api/client';
import { usePeople } from '../api/queries';
import { AdminPerson, Role, Room } from '../api/types';
import useAction from '../hooks/useAction';
import { canReview, ROLE_NAMES } from '../lib/people';
import styles from './AdminDialogs.module.css';
import Dialog from './Dialog';
import Field from './Field';
import fieldStyles from './Field.module.css';

const toggle = (list: string[], item: string) =>
    list.includes(item) ? list.filter((other) => other !== item) : [...list, item];

interface CheckProps {
    label: string;
    isChecked: boolean;
    onToggle: () => void;
}

const Check = ({ label, isChecked, onToggle }: CheckProps) => (
    <label className={styles.check}>
        <input type="checkbox" checked={isChecked} onChange={onToggle} />
        {label}
    </label>
);

const ROOM_NUMBER = /^[a-z0-9][a-z0-9-]{1,14}$/i;
const MAX_CAPACITY = 1000;
const MAX_REQUESTS = 100;

const isWithin = (text: string, max: number) => /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= max;

/** Adds a room, or edits one when it is passed in. */
export const RoomDialog = ({ room, onClose }: { room?: Room; onClose: () => void }) => {
    const { run, isBusy } = useAction();
    const { data: people = [] } = usePeople('');
    const [form, setForm] = useState({
        roomName: room?.roomName ?? '',
        friendlyName: room?.friendlyName ?? '',
        building: room?.building ?? '',
        capacity: String(room?.capacity ?? ''),
        requestLimit: String(room?.requestLimit ?? 5),
        needTCardAccess: room?.needTCardAccess ?? false,
        description: room?.description ?? '',
        roomRules: room?.roomRules ?? '',
        approvers: room?.approvers.map(({ utorid }) => utorid) ?? [],
    });
    const update = (changes: Partial<typeof form>) => setForm({ ...form, ...changes });

    const candidates = [
        ...(room?.approvers ?? []),
        ...people.filter(({ role, utorid }) => canReview(role) && !room?.approvers.some((a) => a.utorid === utorid)),
    ];
    const isComplete =
        (room !== undefined || ROOM_NUMBER.test(form.roomName.trim())) &&
        form.friendlyName.trim() !== '' &&
        isWithin(form.capacity, MAX_CAPACITY) &&
        isWithin(form.requestLimit, MAX_REQUESTS);

    const save = async () => {
        const { roomName, ...rest } = form;
        const changes = { ...rest, capacity: Number(form.capacity), requestLimit: Number(form.requestLimit) };
        const isSaved = await (room
            ? run(() => api.put(`/rooms/${encodeURIComponent(room.roomName)}`, changes), 'Room saved.')
            : run(() => api.post('/rooms', { ...changes, roomName }), 'Room added.'));
        if (isSaved) {
            onClose();
        }
    };

    return (
        <Dialog
            title={room ? `Edit ${room.friendlyName}` : 'Add room'}
            confirmLabel={room ? 'Save changes' : 'Add room'}
            isWide
            isBusy={isBusy}
            canConfirm={isComplete}
            onConfirm={save}
            onClose={onClose}
        >
            <div className={styles.fields}>
                <Field id="room-name" label="Name" isRequired>
                    <input
                        id="room-name"
                        className={fieldStyles.input}
                        maxLength={40}
                        value={form.friendlyName}
                        onChange={(event) => update({ friendlyName: event.target.value })}
                    />
                </Field>
                <Field id="room-number" label="Room number" isRequired>
                    <input
                        id="room-number"
                        className={fieldStyles.input}
                        placeholder="e.g. DH2014"
                        maxLength={15}
                        readOnly={room !== undefined}
                        value={form.roomName}
                        onChange={(event) => update({ roomName: event.target.value })}
                    />
                </Field>
                <Field id="room-building" label="Building" className={styles.wide}>
                    <input
                        id="room-building"
                        className={fieldStyles.input}
                        maxLength={40}
                        value={form.building}
                        onChange={(event) => update({ building: event.target.value })}
                    />
                </Field>
                <Field id="room-seats" label="Seats" isRequired>
                    <input
                        id="room-seats"
                        className={fieldStyles.input}
                        inputMode="numeric"
                        maxLength={4}
                        value={form.capacity}
                        onChange={(event) => update({ capacity: event.target.value })}
                    />
                </Field>
                <Field id="room-limit" label="Open requests per person" isRequired>
                    <input
                        id="room-limit"
                        className={fieldStyles.input}
                        inputMode="numeric"
                        maxLength={3}
                        value={form.requestLimit}
                        onChange={(event) => update({ requestLimit: event.target.value })}
                    />
                </Field>
                <Field id="room-about" label="Description" className={styles.wide}>
                    <input
                        id="room-about"
                        className={fieldStyles.input}
                        maxLength={200}
                        value={form.description}
                        onChange={(event) => update({ description: event.target.value })}
                    />
                </Field>
                <Field id="room-rules" label="Room rules" note="One rule per line." className={styles.wide}>
                    <textarea
                        id="room-rules"
                        className={fieldStyles.input}
                        rows={4}
                        maxLength={1000}
                        value={form.roomRules}
                        onChange={(event) => update({ roomRules: event.target.value })}
                    />
                </Field>
            </div>
            <fieldset className={styles.checks}>
                <legend>Approvers</legend>
                {candidates.map(({ utorid, name }) => (
                    <Check
                        key={utorid}
                        label={name}
                        isChecked={form.approvers.includes(utorid)}
                        onToggle={() => update({ approvers: toggle(form.approvers, utorid) })}
                    />
                ))}
                {candidates.length === 0 && (
                    <span className={styles.none}>Give someone the Approver role first, under People.</span>
                )}
            </fieldset>
            <Check
                label="Opens with a TCard, so students need access"
                isChecked={form.needTCardAccess}
                onToggle={() => update({ needTCardAccess: !form.needTCardAccess })}
            />
        </Dialog>
    );
};

const ROLE_POWERS: Record<Role, string> = {
    student: 'They can book rooms and use groups, and stop approving for any room.',
    approver: 'They can approve requests for the rooms you assign to them.',
    tcard: 'They can see everyone here and manage TCard access. They stop approving for any room.',
    admin: 'They can do everything you can: edit rooms, change roles, and approve requests for every room.',
};

interface RoleDialogProps {
    person: AdminPerson;
    role: Role;
    onClose: () => void;
}

export const RoleDialog = ({ person, role, onClose }: RoleDialogProps) => {
    const { run, isBusy } = useAction();
    const change = async () => {
        await run(
            () => api.put(`/accounts/${person.utorid}/role`, { role }),
            `The role of ${person.name} is now ${ROLE_NAMES[role]}.`,
        );
        onClose();
    };
    return (
        <Dialog
            title={`Change the role of ${person.name} to ${ROLE_NAMES[role]}?`}
            text={ROLE_POWERS[role]}
            confirmLabel="Change role"
            isBusy={isBusy}
            onConfirm={change}
            onClose={onClose}
        />
    );
};

interface AccessDialogProps {
    person: AdminPerson;
    rooms: Room[];
    onClose: () => void;
}

export const AccessDialog = ({ person, rooms, onClose }: AccessDialogProps) => {
    const { run, isBusy } = useAction();
    const [access, setAccess] = useState(person.roomAccess);
    const options = rooms.filter((room) => room.needTCardAccess || person.roomAccess.includes(room.roomName));
    const changed = options.filter(
        ({ roomName }) => access.includes(roomName) !== person.roomAccess.includes(roomName),
    );

    const save = async () => {
        const isSaved = await run(async () => {
            for (const { roomName } of changed) {
                const path = `/rooms/${encodeURIComponent(roomName)}/access/${person.utorid}`;
                await (access.includes(roomName) ? api.put(path) : api.delete(path));
            }
        }, `${person.name} has been told.`);
        if (isSaved) {
            onClose();
        }
    };

    return (
        <Dialog
            title={`TCard access for ${person.name}`}
            text="Tick the rooms their TCard opens. Set it up on the card first: this page only keeps track."
            confirmLabel="Save"
            isBusy={isBusy}
            canConfirm={changed.length > 0}
            onConfirm={save}
            onClose={onClose}
        >
            <div className={styles.checks}>
                {options.map(({ roomName, friendlyName }) => (
                    <Check
                        key={roomName}
                        label={`${friendlyName} (${roomName})${person.waitingForAccess.includes(roomName) ? ', requested' : ''}`}
                        isChecked={access.includes(roomName)}
                        onToggle={() => setAccess(toggle(access, roomName))}
                    />
                ))}
                {options.length === 0 && <span className={styles.none}>No room needs a TCard right now.</span>}
            </div>
        </Dialog>
    );
};
