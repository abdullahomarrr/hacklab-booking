import { ReactNode } from 'react';
import classNames from '../lib/classNames';
import styles from './Label.module.css';

export type Tone = 'green' | 'amber' | 'red' | 'blue' | 'grey';

interface LabelProps {
    tone: Tone;
    className?: string;
    children: ReactNode;
}

/** A small coloured tag, such as "Approved" or "Manager". */
const Label = ({ tone, className, children }: LabelProps) => (
    <span className={classNames(styles.label, styles[tone], className)}>{children}</span>
);

export default Label;
