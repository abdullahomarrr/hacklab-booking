import { CSSProperties, KeyboardEvent } from 'react';
import classNames from '../lib/classNames';
import styles from './Segmented.module.css';

interface SegmentedOption<T> {
    value: T;
    label: string;
    note?: string;
}

interface SegmentedProps<T> {
    label: string;
    options: SegmentedOption<T>[];
    value: T;
    onChange: (value: T) => void;
    tone?: 'navy' | 'white';
    className?: string;
}

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** A row of choices with a highlight that glides to the picked one. */
const Segmented = <T extends string | number>({
    label,
    options,
    value,
    onChange,
    tone = 'white',
    className,
}: SegmentedProps<T>) => {
    const index = options.findIndex((option) => option.value === value);

    const move = (event: KeyboardEvent<HTMLDivElement>) => {
        const step = STEPS[event.key];
        if (step) {
            event.preventDefault();
            const next = (index + step + options.length) % options.length;
            onChange(options[next].value);
            (event.currentTarget.children[next + 1] as HTMLElement).focus();
        }
    };

    return (
        <div
            role="radiogroup"
            aria-label={label}
            className={classNames(styles.track, styles[tone], className)}
            style={{ '--count': options.length, '--index': index } as CSSProperties}
            onKeyDown={move}
        >
            <span className={styles.thumb} aria-hidden="true" />
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={option.value === value}
                    tabIndex={option.value === value ? 0 : -1}
                    className={styles.option}
                    onClick={() => onChange(option.value)}
                >
                    {option.label}
                    {option.note && <small>{option.note}</small>}
                </button>
            ))}
        </div>
    );
};

export default Segmented;
