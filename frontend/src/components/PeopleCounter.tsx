import { CSSProperties, useState } from 'react';
import useGlidingNumber from '../hooks/useGlidingNumber';
import { RequiredMark } from './Field';
import { MinusIcon, PlusIcon } from './icons';
import styles from './PeopleCounter.module.css';

interface PeopleCounterProps {
    value: number; // 0 while the box is empty
    max: number;
    isGliding: boolean; // count up to a new value, as when a group is picked, instead of jumping to it
    onChange: (value: number) => void;
}

/** One number with three ways to set it: buttons, typing, and a slider. */
const PeopleCounter = ({ value, max, isGliding, onChange }: PeopleCounterProps) => {
    const shown = useGlidingNumber(value, isGliding);
    const [typed, setTyped] = useState<string | null>(null); // only while someone is typing
    const set = (next: number) => onChange(Math.max(1, Math.min(max, next)));

    const type = (text: string) => {
        const next = Math.min(max, Number(text.replace(/\D/g, '')));
        setTyped(next > 0 ? String(next) : '');
        onChange(next);
    };

    return (
        <div className={styles.counter}>
            <div className={styles.head}>
                <div className={styles.text}>
                    <label htmlFor="people">
                        How many people?
                        <RequiredMark />
                    </label>
                    <span>Count yourself. The room holds {max}.</span>
                </div>
                <div className={styles.stepper}>
                    <button
                        type="button"
                        aria-label="One less person"
                        disabled={value <= 1}
                        onClick={() => set(value - 1)}
                    >
                        <MinusIcon size={16} />
                    </button>
                    <input
                        id="people"
                        inputMode="numeric"
                        autoComplete="off"
                        required
                        value={typed ?? shown}
                        onChange={(event) => type(event.target.value)}
                        onBlur={() => {
                            setTyped(null);
                            set(value);
                        }}
                    />
                    <button
                        type="button"
                        aria-label="One more person"
                        disabled={value >= max}
                        onClick={() => set(value + 1)}
                    >
                        <PlusIcon size={16} />
                    </button>
                </div>
            </div>
            <div
                className={styles.slider}
                style={{ '--progress': max > 1 ? Math.max(0, value - 1) / (max - 1) : 1 } as CSSProperties}
            >
                <input
                    type="range"
                    aria-label="Number of people"
                    min={1}
                    max={max}
                    value={value}
                    onChange={(event) => set(Number(event.target.value))}
                />
                <i className={styles.track} />
                <i className={styles.fill} />
                <i className={styles.knob} />
            </div>
        </div>
    );
};

export default PeopleCounter;
