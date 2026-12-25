import { Booking, GroupMember, Person, Role } from '../api/types';

const TITLE = /^(Dr|Prof|Professor|Mr|Ms|Mrs|Mx)\.?\s+/i;

/** "Jordan" for Jordan Lee, and "Dr. Patel" for Dr. Amira Patel. */
export const shortName = (name: string): string => {
    const title = TITLE.exec(name)?.[0].trim();
    const words = name.replace(TITLE, '').split(' ');
    return title ? `${title} ${words[words.length - 1]}` : words[0];
};

export const initials = (name: string): string => {
    const words = name.replace(TITLE, '').split(' ').filter(Boolean);
    const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words;
    return letters.map((word) => [...word][0].toUpperCase()).join('');
};

export const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;

/** "Dr. Patel, Dr. Chen and 2 others" */
export const listNames = (people: Person[], max = 2): string => {
    const names = people.slice(0, max).map((person) => shortName(person.name));
    const rest = people.length - names.length;
    if (rest > 0) {
        return `${names.join(', ')} and ${plural(rest, 'other')}`;
    }
    return names.length > 1
        ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
        : (names[0] ?? 'Nobody');
};

export const ROLE_NAMES: Record<Role, string> = {
    student: 'Student',
    approver: 'Approver',
    tcard: 'TCard office',
    admin: 'Admin',
};

export const canReview = (role: Role): boolean => role === 'approver' || role === 'admin';
export const canManageAccess = (role: Role): boolean => role === 'tcard' || role === 'admin';

/** Who a booking is for: "Just you", "DevCrew, 4 people". */
export const describeParty = ({ group, people, author }: Booking, me: string): string => {
    const size = plural(people, 'person', 'people');
    if (group) {
        return `${group.name}, ${size}`;
    }
    if (author.utorid !== me) {
        return `${author.name}, ${size}`;
    }
    return people === 1 ? 'Just you' : `You, ${size}`;
};

export const managerOf = (members: GroupMember[]): GroupMember | undefined =>
    members.find((member) => member.role === 'manager');

export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
