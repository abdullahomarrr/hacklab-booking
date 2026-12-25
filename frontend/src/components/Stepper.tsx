import { Link } from 'react-router-dom';
import classNames from '../lib/classNames';
import { CheckIcon } from './icons';
import styles from './Stepper.module.css';

const STEPS = [
    { title: 'Pick a time', text: 'Room, day and length' },
    { title: 'Details', text: 'Title and who is coming' },
    { title: 'Sent for review', text: 'An approver replies' },
];

interface StepperProps {
    current: number;
    backTo?: string; // where finished steps lead
}

const Stepper = ({ current, backTo }: StepperProps) => (
    <ol className={styles.stepper} aria-label="Booking steps">
        {STEPS.map(({ title, text }, index) => {
            const isDone = index < current;
            const state = isDone ? styles.done : index === current ? styles.current : styles.next;
            const content = (
                <>
                    <span className={styles.circle}>{isDone ? <CheckIcon size={14} weight={3} /> : index + 1}</span>
                    <span className={styles.text}>
                        <span className={styles.title}>
                            {title}
                            {isDone && <span className="visually-hidden"> (done)</span>}
                        </span>
                        <small>{text}</small>
                    </span>
                </>
            );
            return (
                <li
                    key={title}
                    className={classNames(styles.item, state)}
                    aria-current={index === current ? 'step' : undefined}
                >
                    {isDone && backTo ? (
                        <Link to={backTo} className={styles.step}>
                            {content}
                        </Link>
                    ) : (
                        <span className={styles.step}>{content}</span>
                    )}
                    {index < STEPS.length - 1 && <span className={styles.line} aria-hidden="true" />}
                </li>
            );
        })}
    </ol>
);

export default Stepper;
