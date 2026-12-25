import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useActivity, usePeople, useRooms } from '../api/queries';
import { AdminPerson, Role, Room } from '../api/types';
import { AccessDialog, RoleDialog, RoomDialog } from '../components/AdminDialogs';
import { AvatarStack } from '../components/Avatar';
import { Button } from '../components/Button';
import fieldStyles from '../components/Field.module.css';
import { SearchIcon } from '../components/icons';
import Label from '../components/Label';
import { useMe } from '../components/Layout';
import Notice, { Loading } from '../components/Notice';
import Page, { PageHeader } from '../components/Page';
import Segmented from '../components/Segmented';
import tableStyles from '../components/Table.module.css';
import useDebounced from '../hooks/useDebounced';
import classNames from '../lib/classNames';
import { canManageAccess, capitalize, listNames, ROLE_NAMES } from '../lib/people';
import { formatMoment } from '../lib/time';
import styles from './Admin.module.css';

const ROLES = Object.keys(ROLE_NAMES) as Role[];

const SECTIONS = [
    { value: 'rooms', label: 'Rooms' },
    { value: 'people', label: 'People' },
    { value: 'activity', label: 'Activity' },
];

const RoomRow = ({ room, onEdit }: { room: Room; onEdit: () => void }) => (
    <tr>
        <th scope="row">
            <strong>{room.friendlyName}</strong>
            <span>{[room.roomName, room.building].filter(Boolean).join(' · ')}</span>
        </th>
        <td>{room.capacity ?? <span className={styles.muted}>Not set</span>}</td>
        <td>
            {room.approvers.length > 0 ? (
                <div className={styles.approvers}>
                    <AvatarStack people={room.approvers} isColored />
                    {listNames(room.approvers)}
                </div>
            ) : (
                <span className={styles.missing}>
                    {room.waiting > 0 ? 'No approver: an admin has to answer' : 'No approver yet: nobody can book it'}
                </span>
            )}
        </td>
        <td>
            <Label tone={room.needTCardAccess ? 'green' : 'grey'}>{room.needTCardAccess ? 'Yes' : 'No'}</Label>
        </td>
        <td>
            {room.waiting > 0 ? (
                <Link to="/approvals">
                    <strong>{room.waiting}</strong>
                </Link>
            ) : (
                <span className={styles.muted}>0</span>
            )}
        </td>
        <td>
            <Button size="small" aria-label={`Edit ${room.friendlyName}`} onClick={onEdit}>
                Edit
            </Button>
        </td>
    </tr>
);

const Rooms = ({ rooms }: { rooms: Room[] }) => {
    const [editing, setEditing] = useState<Room | 'new' | null>(null);
    return (
        <section id="rooms" aria-labelledby="rooms-title" className={styles.section}>
            <div className={styles.head}>
                <h2 id="rooms-title">Rooms</h2>
                <Button variant="primary" onClick={() => setEditing('new')}>
                    Add room
                </Button>
            </div>
            <div className={classNames(tableStyles.scroll, styles.scroll)}>
                <table className={classNames(tableStyles.table, styles.table)}>
                    <thead>
                        <tr>
                            <th scope="col">Room</th>
                            <th scope="col">Seats</th>
                            <th scope="col">Approvers</th>
                            <th scope="col">TCard needed</th>
                            <th scope="col">Waiting</th>
                            <th scope="col">
                                <span className="visually-hidden">Actions</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rooms.map((room) => (
                            <RoomRow key={room.roomName} room={room} onEdit={() => setEditing(room)} />
                        ))}
                    </tbody>
                </table>
            </div>
            {editing && <RoomDialog room={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
        </section>
    );
};

interface PersonRowProps {
    person: AdminPerson;
    onRole: (role: Role) => void;
    onAccess: () => void;
}

const PersonRow = ({ person, onRole, onAccess }: PersonRowProps) => {
    const me = useMe();
    const { roomAccess, waitingForAccess, approves } = person;
    return (
        <tr>
            <th scope="row">
                <strong>{person.name}</strong>
                <span>
                    {person.utorid} · {person.email}
                </span>
            </th>
            <td>
                {me.role === 'admin' ? (
                    <select
                        aria-label={`Role for ${person.name}`}
                        className={classNames(fieldStyles.input, styles.role)}
                        disabled={person.utorid === me.utorid}
                        title={person.utorid === me.utorid ? 'Another admin has to change your role' : undefined}
                        value={person.role}
                        onChange={(event) => onRole(event.target.value as Role)}
                    >
                        {ROLES.map((role) => (
                            <option key={role} value={role}>
                                {ROLE_NAMES[role]}
                            </option>
                        ))}
                    </select>
                ) : (
                    ROLE_NAMES[person.role]
                )}
            </td>
            <td>{approves.length > 0 ? approves.join(', ') : <span className={styles.muted}>None</span>}</td>
            <td>
                <div className={styles.chips}>
                    {roomAccess.join(', ')}
                    {waitingForAccess.map((roomName) => (
                        <Label key={roomName} tone="amber">
                            {roomName} requested
                        </Label>
                    ))}
                    {roomAccess.length + waitingForAccess.length === 0 && <span className={styles.muted}>None</span>}
                </div>
            </td>
            <td>
                <Button size="small" aria-label={`TCard access for ${person.name}`} onClick={onAccess}>
                    Access
                </Button>
            </td>
        </tr>
    );
};

const People = ({ rooms }: { rooms: Room[] }) => {
    const [search, setSearch] = useState('');
    const { data: people = [], isLoading } = usePeople(useDebounced(search.trim()));
    const [roleChange, setRoleChange] = useState<{ person: AdminPerson; role: Role } | null>(null);
    const [accessFor, setAccessFor] = useState<AdminPerson | null>(null);

    return (
        <section id="people" aria-labelledby="people-title" className={styles.section}>
            <div className={styles.head}>
                <h2 id="people-title">People</h2>
                <label className={styles.search}>
                    <SearchIcon size={16} />
                    <span className="visually-hidden">Search people</span>
                    <input
                        type="search"
                        placeholder="Search by name or UTORid"
                        maxLength={60}
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                </label>
            </div>
            <div className={classNames(tableStyles.scroll, styles.scroll)}>
                <table className={classNames(tableStyles.table, styles.table)}>
                    <thead>
                        <tr>
                            <th scope="col">Person</th>
                            <th scope="col">Role</th>
                            <th scope="col">Approves</th>
                            <th scope="col">TCard rooms</th>
                            <th scope="col">
                                <span className="visually-hidden">Actions</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {people.map((person) => (
                            <PersonRow
                                key={person.utorid}
                                person={person}
                                onRole={(role) => setRoleChange({ person, role })}
                                onAccess={() => setAccessFor(person)}
                            />
                        ))}
                        {people.length === 0 && !isLoading && (
                            <tr>
                                <td colSpan={5} style={{ textAlign: 'left' }}>
                                    Nobody by that name has signed in here yet.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            {roleChange && <RoleDialog {...roleChange} onClose={() => setRoleChange(null)} />}
            {accessFor && <AccessDialog person={accessFor} rooms={rooms} onClose={() => setAccessFor(null)} />}
        </section>
    );
};

const Activity = () => {
    const { data: entries = [] } = useActivity(true);
    return (
        <section id="activity" aria-labelledby="activity-title" className={styles.section}>
            <h2 id="activity-title" style={{ fontSize: 20 }}>
                Recent activity
            </h2>
            <ol className={styles.activity}>
                {entries.map(({ id, actorName, summary, createdAt }) => (
                    <li key={id}>
                        <span>
                            <strong>{actorName}</strong> {summary}
                        </span>
                        <time dateTime={createdAt}>{capitalize(formatMoment(createdAt))}</time>
                    </li>
                ))}
            </ol>
            {entries.length === 0 && <p className={styles.muted}>Nothing has happened yet.</p>}
        </section>
    );
};

const Admin = () => {
    const me = useMe();
    const { data: rooms, error } = useRooms();
    const [section, setSection] = useState(SECTIONS[0].value);
    const isAdmin = me.role === 'admin';

    if (!canManageAccess(me.role)) {
        return (
            <Page title="Admin">
                <Notice mood="sad" title="This page is for admins" text="Ask one if you need something changed." />
            </Page>
        );
    }
    if (!rooms) {
        return (
            <Page title="Admin">
                <Loading error={error} />
            </Page>
        );
    }

    const jumpTo = (id: string) => {
        setSection(id);
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    };

    return (
        <Page title="Admin" className={styles.page}>
            <PageHeader
                title="Admin"
                text={
                    isAdmin ? 'Rooms, who approves them, and who can do what.' : 'Who can open which room with a TCard.'
                }
            >
                {isAdmin && (
                    <Segmented
                        label="Jump to"
                        options={SECTIONS}
                        value={section}
                        onChange={jumpTo}
                        className={styles.sections}
                    />
                )}
            </PageHeader>
            {isAdmin && <Rooms rooms={rooms} />}
            <People rooms={rooms} />
            {isAdmin && <Activity />}
        </Page>
    );
};

export default Admin;
