import { ReactNode } from 'react';
import classNames from '../lib/classNames';
import styles from './Field.module.css';

interface FieldProps {
    id: string;
    label: ReactNode;
    note?: string;
    count?: string; // eg. "12 / 60"
    isRequired?: boolean;
    className?: string;
    children: ReactNode;
}

/** A label, the control it belongs to, and an optional note under it. */
const Field = ({ id, label, note, count, isRequired = false, className, children }: FieldProps) => (
    <div className={classNames(styles.field, className)}>
        <div className={styles.head}>
            <label htmlFor={id} className={styles.label}>
                {label}
                {isRequired && <RequiredMark />}
            </label>
            {count && <span className={styles.count}>{count}</span>}
        </div>
        {children}
        {note && <span className={styles.note}>{note}</span>}
    </div>
);

export const RequiredMark = () => (
    <span aria-hidden="true" className={styles.required}>
        {' *'}
    </span>
);

export default Field;
