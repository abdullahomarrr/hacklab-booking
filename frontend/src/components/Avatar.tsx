import { CSSProperties } from 'react';
import { Person } from '../api/types';
import classNames from '../lib/classNames';
import { initials } from '../lib/people';
import styles from './Avatar.module.css';

const TONES = 7;

/** The same person always gets the same colour. */
const toneOf = (key: string) =>
    styles[`tone${[...key].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % TONES}`];

const sized = (size: number) => ({ '--size': `${size}px` }) as CSSProperties;

interface AvatarProps {
    name: string;
    size?: number;
}

export const Avatar = ({ name, size = 32 }: AvatarProps) => (
    <span className={classNames(styles.avatar, toneOf(name))} style={sized(size)} aria-hidden="true">
        {initials(name)}
    </span>
);

interface AvatarStackProps {
    people: Person[];
    total?: number; // when more people belong to the stack than were passed in
    isColored?: boolean;
}

const MAX_FACES = 3;

/** Up to three overlapping faces. When there are more people, the third says how many. */
export const AvatarStack = ({ people, total = people.length, isColored = false }: AvatarStackProps) => {
    const faces = people.slice(0, total > MAX_FACES ? MAX_FACES - 1 : MAX_FACES);
    const hidden = total - faces.length;
    return (
        <span className={styles.stack} aria-hidden="true">
            {faces.map(({ utorid, name }) => (
                <span key={utorid} className={styles.place}>
                    <span className={styles.name}>{name}</span>
                    <span
                        className={classNames(styles.avatar, isColored ? toneOf(name) : styles.grey)}
                        style={sized(28)}
                    >
                        {initials(name)}
                    </span>
                </span>
            ))}
            {hidden > 0 && (
                <span className={styles.place}>
                    <span className={classNames(styles.avatar, styles.grey)} style={sized(28)}>
                        +{hidden}
                    </span>
                </span>
            )}
        </span>
    );
};
