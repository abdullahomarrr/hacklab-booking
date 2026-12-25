import { ReactNode } from 'react';
import { ApiError } from '../api/client';
import { refresh } from '../api/queries';
import { Button, ButtonLink } from './Button';
import Mascot from './Mascot';
import styles from './Notice.module.css';

interface NoticeProps {
    title: string;
    text?: ReactNode;
    mood?: 'happy' | 'sad';
    children?: ReactNode;
}

/** A centred message with the mascot, for empty lists and problems. */
const Notice = ({ title, text, mood, children }: NoticeProps) => (
    <div className={styles.notice}>
        <Mascot mood={mood} width={96} />
        <h2>{title}</h2>
        {text && <p>{text}</p>}
        {children}
    </div>
);

/** What a page shows until its data arrives, or instead of it when it cannot be loaded. */
export const Loading = ({ error }: { error?: ApiError }) => {
    if (!error) {
        return (
            <div className={styles.waiting} role="status">
                <Notice title="Loading…" />
            </div>
        );
    }
    if (error.status === 403 || error.status === 404) {
        return (
            <Notice mood="sad" title="You cannot open this" text={error.message}>
                <ButtonLink to="/">Back to home</ButtonLink>
            </Notice>
        );
    }
    return (
        <Notice mood="sad" title="This did not load" text={error.message}>
            <Button onClick={() => void refresh()}>Try again</Button>
        </Notice>
    );
};

export default Notice;
