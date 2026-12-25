import { ReactNode, useEffect } from 'react';
import classNames from '../lib/classNames';
import styles from './Page.module.css';

interface PageProps {
    title: string; // for the browser tab
    isFit?: boolean; // show everything at once, without page scroll, on laptops and up
    className?: string;
    children: ReactNode;
}

/** The part of the screen next to the sidebar. */
const Page = ({ title, isFit = false, className, children }: PageProps) => {
    useEffect(() => {
        document.title = `${title} · Hacklab`;
    }, [title]);

    return (
        <main className={styles.main} data-fit={isFit || undefined}>
            <div className={classNames(styles.body, className)}>{children}</div>
        </main>
    );
};

interface PageHeaderProps {
    title: string;
    text?: string;
    children?: ReactNode; // what sits on the right
}

export const PageHeader = ({ title, text, children }: PageHeaderProps) => (
    <header className={styles.header}>
        <div className={styles.heading}>
            <h1>{title}</h1>
            {text && <p>{text}</p>}
        </div>
        {children}
    </header>
);

export default Page;
