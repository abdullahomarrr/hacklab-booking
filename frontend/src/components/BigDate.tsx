import { Day, formatDay } from '../lib/time';
import styles from './BigDate.module.css';

interface BigDateProps {
    day: Day;
    format?: string; // of the small line under the number
}

const BigDate = ({ day, format = 'MMM' }: BigDateProps) => (
    <div className={styles.date}>
        <strong>{formatDay(day, 'D')}</strong>
        <span>{formatDay(day, format)}</span>
    </div>
);

export default BigDate;
