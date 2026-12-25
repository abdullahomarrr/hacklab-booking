import { Link } from 'react-router-dom';
import { Group } from '../api/types';
import { managerOf, plural, shortName } from '../lib/people';
import { AvatarStack } from './Avatar';
import Carousel from './Carousel';
import styles from './GroupPicker.module.css';

const describe = (group: Group): string => {
    const manager = managerOf(group.members);
    const size = plural(group.size, 'member');
    if (group.role === 'manager') {
        return `${size} · you manage it`;
    }
    return manager ? `${size} · run by ${shortName(manager.name)}` : size;
};

interface GroupPickerProps {
    groups: Group[];
    value: string | null;
    onChange: (group: Group) => void;
}

const GroupPicker = ({ groups, value, onChange }: GroupPickerProps) => {
    if (groups.length === 0) {
        return (
            <p className={styles.none}>
                You are not in a group yet. <Link to="/groups">Create one</Link> or book just for yourself.
            </p>
        );
    }
    return (
        <div className={styles.picker}>
            <Carousel
                label="Group"
                role="radiogroup"
                items={groups}
                getKey={(group) => group.id}
                index={groups.findIndex((group) => group.id === value)}
                onChoose={(index) => onChange(groups[index])}
                visible={2}
                gap={10}
            >
                {(group) => (
                    <button
                        type="button"
                        role="radio"
                        aria-checked={group.id === value}
                        className={styles.group}
                        onClick={() => onChange(group)}
                    >
                        <span className={styles.text}>
                            <strong>{group.name}</strong>
                            <small>{describe(group)}</small>
                        </span>
                        <AvatarStack people={group.members} total={group.size} isColored />
                    </button>
                )}
            </Carousel>
        </div>
    );
};

export default GroupPicker;
